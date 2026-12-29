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
          if (abajo && z > -0.3) { abajo = false; return 'arriba'; }
        }
        return mirar(ahora);
      },
      latido: mirar, // quieto sobre la mesa pueden dejar de llegar datos
      get abajo() { return abajo; },
      get hay() { return hay; },
    };
  }

  const api = { SEGUNDOS, codigo, leerCodigo, leerNumero, elegirOpciones, crearGiro };
  if (typeof module !== 'undefined') module.exports = api;
  else raiz.Logica = api;
})(globalThis);
