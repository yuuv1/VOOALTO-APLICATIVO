/*
 * ══ ZEBRA ═════════════════════════════════════════════════════════════
 *
 * Falar direto com a impressora, sem passar pelo PDF.
 *
 * POR QUE EXISTE
 * ─────────────
 * O PDF aberto no Zebra Designer (ou impresso pelo navegador) sai
 * PEQUENO e DEITADO: o Zebra Designer redesenha o PDF, e ninguém sabe
 * de cabeça a escala e o ângulo certainos. Quem sofre com isso é quem
 * despacha todo dia.
 *
 * O ZPL é a linguagem NATIVA da Zebra: cada comando diz exatamente onde
 * cada coisa é desenhada, em PONTOS. Não há escala a adivinhar, não há
 * ângulo a adivinhar. Por isso o caminho certo é o ZPL — e o certo é
 * mandar ele direto para a impressora.
 *
 * COMO FALA COM A IMPRESSORA
 * ─────────────────────────
 * Duas portas, e as duas são tentadas:
 *
 *   1. WebUSB  — a impressora é escolhida na janela do navegador e o ZPL
 *                vai pelo endpoint USB. Não precisa de driver nenhum.
 *                (No Windows, se o driver da Zebra já "pegou" a
 *                impressora, o navegador não consegue — nesse caso o
 *                caminho 2 resolve.)
 *
 *   2. Web Serial — a impressora aparece como porta COM (a "Zebra
 *                Virtual Port") e o ZPL vai por ela.
 *
 * As duas existem só no Chrome/Edge (Chromium). No Firefox e no Safari
 * não existe: aí o caminho é baixar o ZPL e mandar pelo Zebra Setup
 * Utilities.
 *
 * A permissão é do navegador: na primeira vez o usuário escolhe a
 * impressora; depois disso ela fica autorizada e o botão "imprimir ao
 * gerar" manda sozinho — é o "só jogar o arquivo e imprimir".
 */
(function (global) {
  'use strict';

  /* O identificador da Zebra (0x0A5F = 2655). */
  var VENDOR_ZEBRA = 0x0A5F;

  var estado = {
    modo: null,          /* 'usb' ou 'serial' */
    nome: '',
    usb: null,           /* o USBDevice */
    porta: null,         /* a SerialPort */
    ultimoErro: ''
  };

  function temWebUsb() { return !!(global.navigator && global.navigator.usb); }
  function temWebSerial() { return !!(global.navigator && global.navigator.serial); }

  /* ── WebUSB ─────────────────────────────────────────────────────────── */

  /*
   * A interface da impressora: a 0 costuma ser a da impressora, e o
   * endpoint 1 é o de saída. Mas a ZD220 é um dispositivo COMPOSTO
   * (impressora + interface da Zebra), então o código procura a
   * interface que tem um endpoint de SAÍDA (bulk out) em vez de
   * trusting no número.
   */
  async function interfaceDeSaida(device) {
    var configuracao = device.configuration;
    if (!configuracao) {
      await device.selectConfiguration(1);
      configuracao = device.configuration;
    }
    if (!configuracao) return null;
    var interfaces = configuracao.interfaces || [];
    for (var i = 0; i < interfaces.length; i++) {
      var iface = interfaces[i];
      var alternates = iface.alternates || [];
      for (var a = 0; a < alternates.length; a++) {
        var endpoints = alternates[a].endpoints || [];
        for (var e = 0; e < endpoints.length; e++) {
          if (endpoints[e].direction === 'out' && endpoints[e].type === 'bulk') {
            return { numero: iface.interfaceNumber, endpoint: endpoints[e].endpointNumber };
          }
        }
      }
    }
    /* Cai para o caso conhecido: interface 0, endpoint 1. */
    if (interfaces.length) return { numero: interfaces[0].interfaceNumber, endpoint: 1 };
    return null;
  }

  async function conectarUsb() {
    if (!temWebUsb()) throw new Error('Este navegador não tem WebUSB (use Chrome ou Edge).');
    var dispositivos = await global.navigator.usb.getDevices();
    var device = dispositivos.length ? dispositivos[0] : null;
    if (!device) {
      device = await global.navigator.usb.requestDevice({ filters: [{ vendorId: VENDOR_ZEBRA }] });
    }
    if (!device) throw new Error('Nenhuma impressora escolhida.');
    if (!device.opened) await device.open();
    var alvo = await interfaceDeSaida(device);
    if (!alvo) throw new Error('A impressora não expõe um ponto de envio de dados.');
    try {
      await device.claimInterface(alvo.numero);
    } catch (e) {
      /* A interface pode já estar reivindicada por esta página. */
    }
    estado.usb = device;
    estado.modo = 'usb';
    estado.nome = device.productName || 'Zebra (USB)';
    estado.ultimoErro = '';
    return estado.nome;
  }

  async function enviarUsb(zpl) {
    if (!estado.usb) throw new Error('A impressora não está conectada.');
    var dados = new TextEncoder().encode(zpl);
    var alvo = await interfaceDeSaida(estado.usb);
    var numero = alvo ? alvo.endpoint : 1;
    var r = await estado.usb.transferOut(numero, dados);
    if (r && r.status && r.status !== 'ok') {
      throw new Error('A impressora recusou o envio (' + r.status + ').');
    }
    return dados.length;
  }

  /* ── Web Serial ─────────────────────────────────────────────────────── */

  async function conectarSerial() {
    if (!temWebSerial()) throw new Error('Este navegador não tem Web Serial (use Chrome ou Edge).');
    var porta = await global.navigator.serial.requestPort();
    /* A Zebra aceita o ZPL cru na velocidade padrão do terminal. */
    await porta.open({ baudRate: 9600 });
    estado.porta = porta;
    estado.modo = 'serial';
    estado.nome = (porta.getInfo && porta.getInfo().usbVendorId)
      ? 'Zebra (porta serial)'
      : 'Zebra (porta serial)';
    estado.ultimoErro = '';
    return estado.nome;
  }

  async function enviarSerial(zpl) {
    if (!estado.porta) throw new Error('A impressora não está conectada.');
    var dados = new TextEncoder().encode(zpl);
    var writer = estado.porta.writable.getWriter();
    try {
      await writer.write(dados);
    } finally {
      writer.releaseLock();
    }
    return dados.length;
  }

  /* ── a fachada ──────────────────────────────────────────────────────── */

  var Zebra = {
    /* O que este navegador consegue fazer. */
    suporte: function () {
      return { usb: temWebUsb(), serial: temWebSerial() };
    },

    /*
     * Conecta. Tenta o USB primeiro (não precisa de driver); se o
     * Windows estiver com a impressora presa pelo driver, cai para a
     * porta serial.
     */
    conectar: async function (modo) {
      var tentativas = [];
      if (modo === 'usb' || !modo) tentativas.push('usb');
      if (modo === 'serial' || !modo) tentativas.push('serial');
      var erro = null;
      for (var i = 0; i < tentativas.length; i++) {
        try {
          var nome = tentativas[i] === 'usb' ? await conectarUsb() : await conectarSerial();
          return { ok: true, modo: tentativas[i], nome: nome };
        } catch (e) {
          erro = e;
          /* O usuário cancelou a janela de escolha: não insiste. */
          if (e && (e.name === 'NotFoundError' || e.name === 'AbortError')) break;
        }
      }
      estado.ultimoErro = (erro && erro.message) ? erro.message : 'Não foi possível conectar.';
      return { ok: false, erro: estado.ultimoErro };
    },

    /*
     * Já tem impressora autorizada? Aí conecta sozinho (sem abrir a
     * janela do navegador) — é o que permite imprimir ao gerar.
     */
    conectarSeAutorizado: async function () {
      try {
        if (temWebUsb()) {
          var dispositivos = await global.navigator.usb.getDevices();
          if (dispositivos.length) {
            var device = dispositivos[0];
            if (!device.opened) await device.open();
            var alvo = await interfaceDeSaida(device);
            if (alvo) {
              try { await device.claimInterface(alvo.numero); } catch (e) { }
            }
            estado.usb = device;
            estado.modo = 'usb';
            estado.nome = device.productName || 'Zebra (USB)';
            return { ok: true, modo: 'usb', nome: estado.nome };
          }
        }
      } catch (e) { }
      return { ok: false };
    },

    /* Manda o ZPL. */
    enviar: async function (zpl) {
      if (!zpl) throw new Error('Nada para enviar.');
      try {
        if (estado.modo === 'usb') return await enviarUsb(zpl);
        if (estado.modo === 'serial') return await enviarSerial(zpl);
        throw new Error('A impressora não está conectada.');
      } catch (e) {
        estado.ultimoErro = (e && e.message) ? e.message : 'Falha no envio.';
        throw e;
      }
    },

    /* Como está a conexão agora. */
    estado: function () {
      return {
        conectado: estado.modo === 'usb' ? !!estado.usb : estado.modo === 'serial' ? !!estado.porta : false,
        modo: estado.modo,
        nome: estado.nome,
        erro: estado.ultimoErro
      };
    },

    desconectar: async function () {
      try {
        if (estado.usb && estado.usb.opened) await estado.usb.close();
      } catch (e) { }
      try {
        if (estado.porta && estado.porta.readable) await estado.porta.close();
      } catch (e) { }
      estado.usb = null;
      estado.porta = null;
      estado.modo = null;
      estado.nome = '';
    },

    /*
     * Uma etiqueta de TESTE: um retângulo que preenche a folha, com o
     * tamanho escrito. Serve para conferir em 5 segundos se a etiqueta
     * sai do tamanho certo (100×150 mm) e na orientação certa — e para
     * descobrir se a bobina está montada de cabeça pra baixo.
     */
    teste: function (opcoes) {
      opcoes = opcoes || {};
      var dpi = opcoes.dpi || 203;
      var dots = function (mm) { return Math.round(mm * dpi / 25.4); };
      var L = [];
      L.push('^XA');
      L.push('^CI28');
      L.push('^PW' + dots(100));
      L.push('^LL' + dots(150));
      L.push('^LH0,0');
      L.push('^LS0');
      L.push(opcoes.inverter ? '^POI' : '^PON');
      L.push('^PQ1');
      L.push('^PR' + (opcoes.velocidade || 4));
      L.push('^MD' + (opcoes.escuridao || 10));
      L.push('^CF0,30');
      /* A borda da folha: se ela sair cortada, o ZPL está além da
         largura de impressão da impressora. */
      L.push('^FO' + dots(2) + ',' + dots(2) + '^GB' + dots(96) + ',' + dots(146) + ',3^FS');
      L.push('^FO' + dots(8) + ',' + dots(12) + '^A0N,50,50^FDTESTE 100x150mm^FS');
      L.push('^FO' + dots(8) + ',' + dots(28) + '^A0N,34,34^FDCIMA = topo da etiqueta^FS');
      L.push('^FO' + dots(8) + ',' + dots(40) + '^A0N,34,34^FDse sair deitado, marque Inverter^FS');
      L.push('^FO' + dots(8) + ',' + dots(52) + '^A0N,34,34^FDse sair pequeno, a DPI esta errada^FS');
      L.push('^FO' + dots(8) + ',' + dots(64) + '^A0N,34,34^FDZebra Vooalto ' + dpi + 'dpi^FS');
      /* Uma barra de 20 mm: dá para medir com a régua. */
      L.push('^FO' + dots(8) + ',' + dots(80) + '^GB' + dots(20) + ',20,20^FS');
      L.push('^FO' + dots(8) + ',' + dots(90) + '^A0N,30,30^FDisso mede 20 mm^FS');
      L.push('^XZ');
      return L.join('\n');
    }
  };

  global.Zebra = Zebra;
  if (typeof module !== 'undefined' && module.exports) module.exports = Zebra;
})(typeof window !== 'undefined' ? window : globalThis);
