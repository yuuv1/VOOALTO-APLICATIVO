/*
 * ══ ZEBRA ═════════════════════════════════════════════════════════════
 *
 * Falar direto com a impressora, sem passar pelo PDF.
 *
 * POR QUE EXISTE
 * ─────────────
 * O PDF aberto no Zebra Designer (ou impresso pelo navegador) sai
 * PEQUENO e DEITADO: o Zebra Designer redesenha o PDF, e ninguém sabe
 * de cabeça a escala e o ângulo certos. Quem sofre com isso é quem
 * despacha todo dia.
 *
 * O ZPL é a linguagem NATIVA da Zebra: cada comando diz exatamente onde
 * cada coisa é desenhada, em PONTOS. Não há escala a adivinhar, não há
 * ângulo a adivinhar. Por isso o caminho certo é o ZPL — e o certo é
 * mandar ele direto para a impressora.
 *
 * COMO FALA COM A IMPRESSORA
 * ─────────────────────────
 * Duas portas, escolhidas pelo botão que a pessoa aperta:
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

  /* A velocidade padrão da porta serial da Zebra. */
  var BAUD_PADRAO = 9600;

  var estado = {
    modo: null,          /* 'usb' ou 'serial' */
    nome: '',
    usb: null,           /* o USBDevice */
    usbInterface: null,  /* a interface USB que leva o ZPL */
    porta: null,         /* a SerialPort */
    baud: BAUD_PADRAO,
    ultimoErro: ''
  };

  function temWebUsb() { return !!(global.navigator && global.navigator.usb); }
  function temWebSerial() { return !!(global.navigator && global.navigator.serial); }

  /*
   * O modo que funcionou por último (usb ou serial). Serve para a
   * impressão automática reconectar no mesmo caminho que a pessoa já
   * usou — sem trocar de porta por baixo dos panos.
   */
  var CHAVE_MODO = 'vooalto.zebra.modo';
  function guardarModo(modo) {
    try { if (global.localStorage) global.localStorage.setItem(CHAVE_MODO, modo); } catch (e) { }
  }
  function modoGuardado() {
    try { return (global.localStorage && global.localStorage.getItem(CHAVE_MODO)) || ''; } catch (e) { return ''; }
  }

  /* Um erro já traduzido: marcar para não traduzir duas vezes. */
  function erroTraduzido(mensagem) {
    var e = new Error(mensagem);
    e.traduzido = true;
    return e;
  }

  /* ── WebUSB ─────────────────────────────────────────────────────────── */

  /*
   * ══ ONDE ESTÁ A PORTA DE SAÍDA ════════════════════════════════════
   *
   * A ZD220 é um dispositivo USB COMPOSTO: tem a interface da
   * IMPRESSORA (classe USB Printer, 7) e a interface da ZEBRA
   * (classe específica do fabricante, 255). O ZPL entra pela segunda.
   *
   * Isso importa porque no Windows o driver da Zebra fica com a
   * interface da IMPRESSORA: se o código reivindicar a primeira que
   * aparecer, o Windows recusa ("access denied") e a etiqueta nunca
   * sai. Por isso:
   *
   *   1. TODAS as interfaces com endpoint de SAÍDA são levantadas;
   *   2. a da Zebra (classe 255) vem PRIMEIRA na lista;
   *   3. na hora de mandar, cada uma é tentada por vez — a que
   *      funcionar fica com a impressora.
   */
  async function interfacesDeSaida(device) {
    if (!device.opened) await device.open();
    if (!device.configuration) {
      /* A configuração ativa tem o valor que o próprio aparelho
         informou; se não disser, a 1 (a padrão da Zebra). */
      await device.selectConfiguration(1);
    }
    var configuracao = device.configuration;
    if (!configuracao) return [];
    var lista = [];
    var interfaces = configuracao.interfaces || [];
    for (var i = 0; i < interfaces.length; i++) {
      var iface = interfaces[i];
      var alternates = iface.alternates || [];
      for (var a = 0; a < alternates.length; a++) {
        var alt = alternates[a];
        var endpoints = alt.endpoints || [];
        for (var e = 0; e < endpoints.length; e++) {
          if (endpoints[e].direction === 'out' && endpoints[e].type === 'bulk') {
            lista.push({
              numero: iface.interfaceNumber,
              endpoint: endpoints[e].endpointNumber,
              classe: alt.interfaceClass,
              alternada: alt.alternateSetting,
              maxima: endpoints[e].packetSize
            });
          }
        }
      }
    }
    /* A interface da Zebra (classe 255) é a que aceita o ZPL: ela vem
       primeiro. A classe 7 (impressora) é a do driver do Windows. */
    lista.sort(function (x, y) {
      var xZebra = (x.classe === 255) ? 0 : 1;
      var yZebra = (y.classe === 255) ? 0 : 1;
      if (xZebra !== yZebra) return xZebra - yZebra;
      return x.numero - y.numero;
    });
    return lista;
  }

  /* Reivindica a interface e escolhe o "alternate" certo, se houver. */
  async function reivindicar(device, item) {
    await device.claimInterface(item.numero);
    /* Algumas impressoras só aceitam dados depois de escolher o
       "alternate" da interface. Se não der, segue do mesmo jeito. */
    if (item.alternada !== undefined && item.alternada !== null &&
        typeof device.selectAlternateInterface === 'function') {
      try {
        await device.selectAlternateInterface(item.numero, item.alternada);
      } catch (e) { /* sem alternate é normal */ }
    }
  }

  /* O erro do navegador, traduzido — a mensagem é o que guia a pessoa. */
  function explicarErro(e) {
    var m = (e && e.message) ? e.message : String(e || '');
    if (e && e.traduzido) return m;
    if (/access denied|not accessible|claim/i.test(m)) {
      return 'O Windows está com a interface da impressora presa pelo driver da Zebra. ' +
        'Use a porta COM (botão "Conectar pela porta COM") ou mande o ZPL pelo Zebra Setup Utilities.';
    }
    if (/no port selected|no device selected/i.test(m)) {
      return 'A janela de escolha foi cancelada. Nada foi conectado.';
    }
    if (/not found|no matching|failed to find/i.test(m)) {
      return 'A impressora não apareceu na lista. Confira se ela está ligada e no cabo USB.';
    }
    if (/already open|device is open/i.test(m)) {
      return 'A impressora já está aberta por outro programa (Zebra Designer?). Feche e tente de novo.';
    }
    if (/network|binding|timeout|disconnected/i.test(m)) {
      return 'A impressora não respondeu (cabo solto, ela desligou ou a porta mudou). ' +
        'Reconecte o cabo e aperte "Conectar" de novo.';
    }
    return m;
  }

  /* A pessoa cancelou a janela de escolha? */
  function ehCancelamento(e) {
    var m = (e && e.message) ? e.message : String(e || '');
    return /no port selected|no device selected|abort/i.test(m);
  }

  /* O dispositivo USB que é a Zebra (e não outra coisa autorizada). */
  function ehZebra(device) {
    if (!device) return false;
    if (device.usbVendorId === VENDOR_ZEBRA) return true;
    var nome = (device.productName || '') + ' ' + (device.manufacturerName || '');
    return /zebra|zd2|zd4|zd6|zt4/i.test(nome);
  }

  async function conectarUsb() {
    if (!temWebUsb()) throw new Error('Este navegador não tem WebUSB (use Chrome ou Edge).');
    var dispositivos = await global.navigator.usb.getDevices();
    var device = null;
    /* Pode haver mais de um aparelho autorizado: a Zebra vem primeiro. */
    for (var i = 0; i < dispositivos.length; i++) {
      if (ehZebra(dispositivos[i])) { device = dispositivos[i]; break; }
    }
    if (!device) device = dispositivos.length ? dispositivos[0] : null;
    if (!device) {
      device = await global.navigator.usb.requestDevice({ filters: [{ vendorId: VENDOR_ZEBRA }] });
    }
    if (!device) throw new Error('Nenhuma impressora escolhida.');
    var lista = await interfacesDeSaida(device);
    if (!lista.length) throw new Error('A impressora não expõe uma porta de envio de dados.');
    /* Reivindica a primeira que der: a da Zebra, se houver. */
    var escolhida = null;
    var problemas = [];
    for (var i = 0; i < lista.length; i++) {
      try {
        await reivindicar(device, lista[i]);
        escolhida = lista[i];
        break;
      } catch (e) {
        problemas.push('interface ' + lista[i].numero + ': ' + explicarErro(e));
      }
    }
    if (!escolhida) {
      throw erroTraduzido(problemas.join('; ') || 'não deu para abrir a impressora');
    }
    estado.usb = device;
    estado.usbInterface = escolhida;
    estado.modo = 'usb';
    estado.nome = device.productName || 'Zebra (USB)';
    estado.ultimoErro = '';
    return estado.nome;
  }

  async function enviarUsb(zpl) {
    if (!estado.usb) throw new Error('A impressora não está conectada.');
    var dados = new TextEncoder().encode(zpl);
    var lista = await interfacesDeSaida(estado.usb);
    /* A interface que já funcionou vem PRIMEIRO; as outras ficam como
       reserva, caso o aparelho peça a porta da impressora. */
    if (estado.usbInterface) {
      var guardar = estado.usbInterface;
      lista = lista.filter(function (x) { return x.numero !== guardar.numero; });
      lista.unshift(guardar);
    }
    var erros = [];
    /* A interface que já funcionou é a primeira a tentar; as outras
       ficam de reserva. Ela só é trocada depois que o envio passa. */
    var atual = estado.usbInterface;
    for (var i = 0; i < lista.length; i++) {
      try {
        if (!atual || atual.numero !== lista[i].numero) {
          await reivindicar(estado.usb, lista[i]);
        }
        var r = await estado.usb.transferOut(lista[i].endpoint, dados);
        if (r && r.status && r.status !== 'ok') {
          throw new Error('a impressora recusou o envio (' + r.status + ')');
        }
        estado.usbInterface = lista[i];
        return dados.length;
      } catch (e) {
        erros.push('interface ' + lista[i].numero + ': ' + explicarErro(e));
      }
    }
    throw erroTraduzido(erros.join('; ') || 'falha no envio');
  }

  /* ── Web Serial ─────────────────────────────────────────────────────── */

  async function conectarSerial(baud) {
    if (!temWebSerial()) throw new Error('Este navegador não tem Web Serial (use Chrome ou Edge).');
    var porta = await global.navigator.serial.requestPort();
    /* A Zebra aceita o ZPL cru na velocidade do terminal. */
    await porta.open({ baudRate: baud || BAUD_PADRAO });
    estado.porta = porta;
    estado.baud = baud || BAUD_PADRAO;
    estado.modo = 'serial';
    estado.nome = 'Zebra (porta COM)';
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
     * Conecta. Cada botão pede um jeito só:
     *   'usb'    → só a USB (não abre a janela da porta COM);
     *   'serial' → só a porta COM.
     * Sem argumento, tenta a USB e depois a porta COM.
     *
     * A REGRA IMPORTANTE: se a USB falhar por um motivo TÉCNICO e a
     * pessoa cancelar a janela da porta COM depois, o erro que aparece
     * é o da USB — senão a pessoa acha que cancelou e o problema
     * real (o driver segurando a impressora) fica escondido.
     */
    conectar: async function (modo, opcoes) {
      opcoes = opcoes || {};
      var tentativas = [];
      if (modo === 'usb' || !modo) tentativas.push('usb');
      if (modo === 'serial') tentativas.push('serial');
      if (!modo && temWebSerial()) tentativas.push('serial');

      var erroTecnico = null;    /* a primeira falha de verdade */
      var cancelado = false;
      for (var i = 0; i < tentativas.length; i++) {
        try {
          var nome = tentativas[i] === 'usb'
            ? await conectarUsb()
            : await conectarSerial(opcoes.baud);
          guardarModo(tentativas[i]);
          return { ok: true, modo: tentativas[i], nome: nome };
        } catch (e) {
          if (ehCancelamento(e)) {
            /* Cancelou a janela: para aqui, senão a pessoa cancela
               duas e não sabe qual deu erro. */
            cancelado = true;
            if (!erroTecnico) erroTecnico = e;
            break;
          }
          if (!erroTecnico) erroTecnico = e;
        }
      }
      if (!erroTecnico) erroTecnico = new Error('Não foi possível conectar.');
      estado.ultimoErro = explicarErro(erroTecnico);
      return { ok: false, erro: estado.ultimoErro, cancelado: cancelado };
    },

    /*
     * Já tem impressora autorizada? Aí conecta sozinho (sem abrir a
     * janela do navegador) — é o que permite imprimir ao gerar.
     */
    conectarSeAutorizado: async function (opcoes) {
      opcoes = opcoes || {};
      var baud = opcoes.baud || BAUD_PADRAO;
      /* A porta serial já autorizada também vale — e é a mais
         confiável no Windows. A USB vem antes quando foi ela que
         funcionou por último. */
      if (temWebSerial() && modoGuardado() !== 'usb') {
        try {
          var portas = await global.navigator.serial.getPorts();
          if (portas && portas.length) {
            var p = portas[0];
            if (!p.writable) await p.open({ baudRate: baud });
            estado.porta = p;
            estado.baud = baud;
            estado.modo = 'serial';
            estado.nome = 'Zebra (porta COM)';
            estado.ultimoErro = '';
            guardarModo('serial');
            return { ok: true, modo: 'serial', nome: estado.nome };
          }
        } catch (e) { }
      }
      if (temWebUsb()) {
        try {
          var dispositivos = await global.navigator.usb.getDevices();
          if (dispositivos && dispositivos.length) {
            var device = null;
            for (var j = 0; j < dispositivos.length; j++) {
              if (ehZebra(dispositivos[j])) { device = dispositivos[j]; break; }
            }
            if (!device) device = dispositivos[0];
            var lista = await interfacesDeSaida(device);
            var escolhida = null;
            for (var i = 0; i < lista.length; i++) {
              try {
                await reivindicar(device, lista[i]);
                escolhida = lista[i];
                break;
              } catch (e) { }
            }
            if (!escolhida) return { ok: false };
            estado.usb = device;
            estado.usbInterface = escolhida;
            estado.modo = 'usb';
            estado.nome = device.productName || 'Zebra (USB)';
            estado.ultimoErro = '';
            guardarModo('usb');
            return { ok: true, modo: 'usb', nome: estado.nome };
          }
        } catch (e) { }
      }
      /* E se a USB não estiver autorizada, tenta a porta COM. */
      if (temWebSerial() && modoGuardado() !== 'serial') {
        try {
          var portas2 = await global.navigator.serial.getPorts();
          if (portas2 && portas2.length) {
            var p2 = portas2[0];
            if (!p2.writable) await p2.open({ baudRate: baud });
            estado.porta = p2;
            estado.baud = baud;
            estado.modo = 'serial';
            estado.nome = 'Zebra (porta COM)';
            estado.ultimoErro = '';
            guardarModo('serial');
            return { ok: true, modo: 'serial', nome: estado.nome };
          }
        } catch (e) { }
      }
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
        estado.ultimoErro = explicarErro(e);
        throw erroTraduzido(estado.ultimoErro);
      }
    },

    /* Como está a conexão agora. */
    estado: function () {
      return {
        conectado: estado.modo === 'usb' ? !!estado.usb : estado.modo === 'serial' ? !!estado.porta : false,
        modo: estado.modo,
        nome: estado.nome,
        interface: estado.usbInterface ? estado.usbInterface.numero : null,
        classe: estado.usbInterface ? estado.usbInterface.classe : null,
        baud: estado.baud,
        erro: estado.ultimoErro
      };
    },

    desconectar: async function () {
      try {
        if (estado.usb && estado.usb.opened) await estado.usb.close();
      } catch (e) { }
      try {
        if (estado.porta && typeof estado.porta.close === 'function') await estado.porta.close();
      } catch (e) { }
      estado.usb = null;
      estado.usbInterface = null;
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
