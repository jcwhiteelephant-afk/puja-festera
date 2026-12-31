// Lo que no toca la pantalla ni el sonido.
(function (raiz) {
  'use strict';

  const SEGUNDOS = [3, 5, 10, 20, 30, 45];
  const ABAJO_MS = 400;

  // El QR de la carta lleva solo esto: ni la dirección de la página ni nada de la canción.
  const codigo = (numero) => `FESTERA${numero}`;
  function leerCodigo(texto) {
    const m = /^\s*FESTERA([1-9]\d{0,3})\s*$/i.exec(texto || '');
    return m ? Number(m[1]) : null;
  }
  function leerNumero(texto) {
    const m = /^\s*0*([1-9]\d{0,3})\s*$/.exec(texto || '');
    return m ? Number(m[1]) : null;
  }

  function barajar(lista, azar) {
    const copia = lista.slice();
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  // Tres títulos: el bueno y dos más, del mismo tipo si los hay.
  function elegirOpciones(numero, canciones, azar = Math.random) {
    const buena = canciones[numero], todas = Object.values(canciones);
    const titulos = (lista) => barajar([...new Set(lista.map((c) => c.titulo))].filter((t) => t !== buena.titulo), azar);
    const mismoTipo = titulos(todas.filter((c) => c.tipo === buena.tipo));
    const resto = titulos(todas).filter((t) => !mismoTipo.includes(t));
    const otros = [...mismoTipo, ...resto].slice(0, 2);
    return otros.length < 2 ? [] : barajar([buena.titulo, ...otros], azar);
  }

  const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // Otras formas de decir una palabra de un título: en castellano, en valenciano o como suena.
  const TAMBIEN = {
    xabia: 'javea chabia', ambaixador: 'embajador embaixador', coixo: 'cojo coxo', creu: 'cruz', daura: 'dorada', drac: 'dragon', sinc: 'cinco cinc zinc', chimo: 'ximo', cid: 'sid zid',
    aleluya: 'aleluia alleluia hallelujah', piccadilly: 'picadeli', churumbelerias: 'xurumbeleries', amet: 'hamet ahmed amed', entra: 'entrada', cristia: 'cristiano', ix: 'sale surt', ferro: 'hierro', xavier: 'javier javi', pas: 'paso', berebers: 'bereberes',
    ligeros: 'lligeros lleugers', caballeros: 'cavallers', fiesta: 'festa', jamalajam: 'yamalajam', jessica: 'yesica', suspiros: 'sospirs', espana: 'espanya',
  };
  const deOido = (t) => t.replace(/qu/g, 'k').replace(/c(?=[aou])/g, 'k').replace(/v/g, 'b').replace(/(.)\1/g, '$1');
  // Letras que hay que cambiar para que lo escrito sea el comienzo de la palabra.
  function erratas(escrito, palabra) {
    let fila = Array.from({ length: palabra.length + 1 }, (_, i) => i);
    for (let i = 1; i <= escrito.length; i++) {
      const nueva = [i];
      for (let j = 1; j <= palabra.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (escrito[i - 1] === palabra[j - 1] ? 0 : 1));
      fila = nueva;
    }
    return Math.min(...fila);
  }
  function sePareceA(escrito, palabra) {
    if (palabra.includes(escrito)) return true;
    const margen = escrito.length >= 7 ? 2 : escrito.length >= 5 ? 1 : 0;
    return margen > 0 && palabra.length > 3 && erratas(deOido(escrito), deOido(palabra)) <= margen;
  }

  // Títulos que se parecen a lo escrito, o null si hay menos de tres letras. No sabe qué carta es, para no dar pistas.
  // todos: la lista entera, sin escribir nada.
  function buscarTitulos(texto, canciones, todos = false) {
    const escrito = simple(texto), junto = escrito.replace(/ /g, '');
    if (junto.length < 3 && !todos) return null;
    const todas = escrito.split(' '), largas = todas.filter((p) => p.length > 2), palabras = largas.length ? largas : [junto];
    const titulos = [...new Set(Object.values(canciones).map((c) => c.titulo))].sort((a, b) => a.localeCompare(b, 'es'));
    if (todos) return titulos;
    const deTitulo = (t) => simple(t).split(' ').flatMap((p) => [p, ...(TAMBIEN[p] || '').split(' ').filter(Boolean)]);
    const cumple = (como) => titulos.filter((t) => sePareceA(junto, simple(t).replace(/ /g, '')) || palabras[como]((p) => deTitulo(t).some((q) => sePareceA(p, q))));
    const exactos = cumple('every');
    return exactos.length ? exactos : cumple('some');
  }
  const esAcierto = (titulo, cancion) => titulo !== null && simple(titulo) === simple(cancion.titulo);

  // Dice «abajo» cuando lleva un momento con la pantalla contra la mesa, y «arriba» cuando se levanta. Cada cosa, una vez.
  function crearGiro() {
    let desde = null, abajo = false, hay = false;
    function mirar(ahora) {
      if (abajo || desde === null || ahora - desde < ABAJO_MS) return null;
      abajo = true;
      return 'abajo';
    }
    return {
      medir(beta, gamma, ahora) {
        if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
        hay = true;
        const r = Math.PI / 180, z = Math.cos(beta * r) * Math.cos(gamma * r); // 1: pantalla hacia arriba; -1: boca abajo
        if (z < -0.85) desde = desde ?? ahora;
        else {
          desde = null;
          // Unos 45 grados: antes de que se pueda ver la pantalla por debajo.
          if (abajo && z > -0.7) { abajo = false; return 'arriba'; }
        }
        return mirar(ahora);
      },
      latido: mirar, // quieto sobre la mesa pueden dejar de llegar datos
      get abajo() { return abajo; },
      get hay() { return hay; },
    };
  }

  // Dice si la posición de una canción sube seguida, como cuando suena, aunque llegue a saltos. Una vuelta atrás o un salto
  // demasiado grande empieza la cuenta otra vez, y si se queda quieta deja de contar.
  function crearAvance() {
    let desde = null, cambio = null;
    return {
      medir(posicion, ahora) {
        if (!cambio || posicion < cambio.posicion || posicion - cambio.posicion > (ahora - cambio.ahora) / 1000 + 0.5) desde = cambio = { posicion, ahora };
        else if (posicion > cambio.posicion) cambio = { posicion, ahora };
        return posicion - desde.posicion >= 0.25 && ahora - desde.ahora >= 250 && ahora - cambio.ahora < 1200;
      },
    };
  }

  const api = { SEGUNDOS, codigo, leerCodigo, leerNumero, elegirOpciones, crearGiro, crearAvance, buscarTitulos, esAcierto };
  if (typeof module !== 'undefined') module.exports = api;
  else raiz.Logica = api;
})(globalThis);
