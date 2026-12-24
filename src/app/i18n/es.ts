import type { Messages } from './en';

/*
 * Every text in Spanish: neutral, Latin American, with "tú" (ADR 0011). The same words throughout: ruleta, opción, girar,
 * peso, en pausa, sorteo, modo infortunio. "Quitar" takes an option off the list, "eliminar" deletes a saved wheel and
 * "borrar" clears the results. A change to a text here needs a look by someone fluent before it is merged.
 */

const quoted = (names: readonly string[]) => names.map((name) => `"${name}"`).join(', ');
const onOff = (on: boolean) => (on ? 'activado' : 'desactivado');
/** With a no-break space before the sign. */
const percent = (value: number) => `${String(value)}\u00a0%`;

export const ES: Messages = {
  name: 'Wheel of Misfortune',

  undo: 'Deshacer',
  save: 'Guardar',
  cancel: 'Cancelar',
  edit: 'Editar',
  moveUp: 'Subir',
  moveDown: 'Bajar',
  enterSaves: 'Enter guarda, Esc cancela.',
  percent,
  weighted: (label, weight) => `${label} (peso ${String(weight)})`,

  // Changing one needs a release of its own first: storage/old-keys.ts must know it before it is shown.
  samples: [
    'Lavar los platos',
    'Sacar la basura',
    'Doblar la ropa',
    'Pasear al perro',
    'Limpiar el baño',
    'Comprar los snacks',
  ],

  starters: {
    dinner: { name: 'Cena', options: ['Pizza', 'Tacos', 'Sushi', 'Pasta', 'Curry', 'Salteado'] },
    chores: {
      name: 'Tareas',
      options: ['Platos', 'Ropa', 'Aspirar', 'Basura', 'Cocinar', 'Baño'],
    },
    'yes-no': { name: 'Sí o no', options: ['Sí', 'No'] },
  },

  addErrors: {
    empty: () => 'Primero escribe una opción.',
    'input-too-long': ({ list }) =>
      `Es demasiado texto de una vez (${String(list)} caracteres como máximo).`,
    'label-too-long': ({ label }) =>
      `Cada opción puede tener ${String(label)} caracteres como máximo.`,
    duplicate: () => 'Esa opción ya está en la ruleta.',
    'too-many': ({ options }) => `La ruleta admite ${String(options)} opciones como máximo.`,
    spinning: () => 'Espera a que la ruleta se detenga.',
    'weight-range': ({ weight }) =>
      `El peso va de 1 a ${String(weight)}. Para dejar el número en el nombre, agrega x1 después.`,
    several: () => 'Cambia una opción a la vez: un nombre no puede llevar comas.',
    missing: () => 'Esa opción ya no está en la ruleta.',
  },

  wheelsErrors: {
    'empty-name': () => 'Primero escribe un nombre.',
    'name-too-long': ({ name }) => `Un nombre puede tener ${String(name)} caracteres como máximo.`,
    'no-options': () => 'Agrega una opción a la ruleta antes de guardarla.',
    full: ({ wheels }) =>
      `Puedes guardar ${String(wheels)} ruletas como máximo. Elimina una primero.`,
    exists: () => 'Ya hay una ruleta guardada con ese nombre. No se cambió nada.',
    missing: () => 'Esa ruleta ya no está guardada.',
    spinning: () => 'Espera a que la ruleta se detenga.',
    storage: () => 'No se cambió nada: el almacenamiento de este navegador está bloqueado o lleno.',
  },

  // Each follows "No se pudo abrir ese enlace." or "No se pudo importar ese archivo."
  portableErrors: {
    'too-large': 'Es demasiado grande para ser una ruleta. No se cambió nada.',
    damaged: 'Está dañado o incompleto y no se puede leer. No se cambió nada.',
    'not-a-wheel': 'No es una ruleta de Wheel of Misfortune. No se cambió nada.',
    'newer-version':
      'Se creó con una versión más nueva de la aplicación. Recarga esta página y vuelve a intentarlo. No se cambió nada.',
    'broken-rule':
      'Una de sus ruletas no cumple una regla: por ejemplo, tiene un nombre repetido, demasiadas opciones o un carácter oculto. No se cambió nada.',
  },

  framed: {
    notice: 'La ruleta está desactivada dentro del marco de otro sitio.',
    open: 'Abrir Wheel of Misfortune en su propia pestaña',
  },

  topbar: {
    tagline: 'Deja que el destino decida a quién le toca.',
    theme: 'Tema',
    themes: { system: 'Sistema', light: 'Claro', dark: 'Oscuro' },
    palette: 'Colores',
    palettes: { classic: 'Clásico', ocean: 'Océano', forest: 'Bosque' },
    language: 'Idioma',
    languages: { system: 'Sistema', en: 'English', es: 'Español' },
    help: 'Atajos de teclado',
    helpHint: 'Atajos de teclado (?)',
  },

  stage: {
    title: 'La ruleta',
    emptyWheel: 'Ruleta vacía',
    wheel: (options) =>
      `Ruleta con ${String(options.length)} ${options.length === 1 ? 'opción' : 'opciones'}: ${options
        .map(({ label, weight }) => (weight === 1 ? label : `${label} \u00d7${String(weight)}`))
        .join(', ')}`,
    spin: 'Girar',
    spinning: 'Girando…',
    controls: 'Controles del giro',
    hint: { before: 'O presiona ', key: 'Espacio', after: '.' },
    skip: 'Saltar',
    chosen: 'El destino eligió:',
    tooFewActive:
      'Para girar se necesitan dos opciones que no estén en pausa. Reanuda o agrega alguna.',
    tooFew: 'Agrega al menos dos opciones para girar.',
    spinLength: 'Duración del giro',
    spinLengths: { none: 'Ninguna', short: 'Corta', normal: 'Normal', long: 'Larga' },
    effects: 'Sonido y confeti',
    sound: 'Sonido',
    volume: 'Volumen',
    confetti: 'Confeti',
    present: 'Vista de presentación',
    leavePresenter: 'Salir de la vista de presentación',
  },

  footer: 'Funciona sin conexión. Nada sale de este dispositivo a menos que lo compartas.',

  saveWarning: {
    unreadable:
      'No se pueden leer tus opciones guardadas, así que los cambios que hagas aquí no se guardan. Recarga la página para volver a intentarlo.',
    failed:
      'No se pueden guardar los cambios: el almacenamiento de este navegador está bloqueado o lleno.',
  },

  bar: {
    label: 'Agregar opciones',
    placeholder: 'pizza, tacos, sushi',
    add: 'Agregar',
    hint: {
      before:
        'Separa varias con comas o pega una por línea. Termina una con x2 para que sea el doble de probable. ',
      after: ' te trae aquí desde cualquier parte.',
    },
    willAdd: (options) => `Presiona Enter para agregar ${options.join(', ')}.`,
    addedOne: (option) => `Se agregó ${option}.`,
    addedSeveral: (count) => `Se agregaron ${String(count)} opciones.`,
    pasteTooLong: ({ list }) =>
      `Es demasiado texto de una vez (${String(list)} caracteres como máximo). No se pegó nada.`,
  },

  options: {
    title: 'Opciones',
    eliminate: 'Modo infortunio: quitar la opción ganadora después de cada giro',
    empty: 'Todavía no hay opciones.',
    paused: 'En pausa',
    weight: (weight) => `peso ${String(weight)}`,
    pause: 'Pausar',
    resume: 'Reanudar',
    editNamed: (label) => `Editar ${label}`,
    pauseNamed: (label) => `Pausar ${label}`,
    resumeNamed: (label) => `Reanudar ${label}`,
    moveUpNamed: (label) => `Subir ${label}`,
    moveDownNamed: (label) => `Bajar ${label}`,
    removeNamed: (label) => `Quitar ${label}`,
    sort: 'Ordenar de la A a la Z',
    shuffle: 'Mezclar',
    clear: 'Quitar todas',
    willSave: (option) => `Presiona Enter para guardar ${option}.`,
    saved: (label, weight) =>
      weight === 1 ? `Se guardó "${label}".` : `Se guardó "${label}" (peso ${String(weight)}).`,
    pausedNamed: (label) => `"${label}" está en pausa.`,
    resumedNamed: (label) => `"${label}" ya no está en pausa.`,
    moved: (label, position, of) =>
      `"${label}" pasó a la posición ${String(position)} de ${String(of)}.`,
    removed: (label) => `Se quitó "${label}". Puedes deshacerlo.`,
    cleared: 'Se quitaron todas las opciones. Puedes deshacerlo.',
    back: 'Tus opciones anteriores están de vuelta.',
    sorted: 'Opciones ordenadas de la A a la Z. Puedes deshacerlo.',
    alreadySorted: 'Ya estaban en orden.',
    shuffled: 'Se mezclaron las opciones. Puedes deshacerlo.',
    shuffledSame: 'Al mezclar, el orden quedó igual.',
    starters: 'Ruletas de ejemplo',
    starterNamed: (name) => `${name}, ruleta de ejemplo`,
    starterLoaded: (name) => `Se cargó la ruleta de ejemplo "${name}". Puedes deshacerlo.`,
    starterAlready: (name) => `La ruleta de ejemplo "${name}" ya está cargada.`,
  },

  share: {
    copy: 'Copiar enlace a esta ruleta',
    showCode: 'Mostrar código QR',
    hideCode: 'Ocultar código QR',
    note: 'Cualquiera que tenga el enlace o el código puede leer las opciones.',
    address: 'Enlace a esta ruleta',
    code: 'Código QR del enlace a esta ruleta',
    codeHint: (leftOut) =>
      `Escanéalo con otro dispositivo para abrir esta ruleta.${leftOut ? ' Las opciones en pausa no se incluyen.' : ''}`,
    copied: (leftOut) =>
      `Enlace copiado.${leftOut ? ' Las opciones en pausa no se incluyen.' : ''}`,
    copyRefused: 'Este navegador no permitió copiar. Copia el enlace de abajo.',
    codeShown: (leftOut) =>
      `Se muestra el código QR.${leftOut ? ' Las opciones en pausa no se incluyen.' : ''}`,
    codeTooBig: 'Esta ruleta es demasiado grande para un código QR. Mejor copia el enlace.',
    noOptions: 'Agrega una opción que no esté en pausa y luego copia el enlace.',
    hidden:
      'Una opción tiene un carácter oculto o nada visible, así que no se creó ningún enlace. Edítala o quítala y vuelve a intentarlo.',
  },

  offer: {
    title: 'Alguien compartió una ruleta contigo',
    question:
      '¿Quieres usarla en lugar de tus opciones actuales? Puedes deshacerlo, y tus ruletas guardadas quedan como están.',
    odds: (weight, chance) =>
      `(peso ${String(weight)}, ${chance === 0 ? `menos del ${percent(1)}` : percent(chance)} de probabilidad)`,
    use: 'Usar esta ruleta',
    keep: 'Conservar la mía',
    used: 'Ahora usas la ruleta del enlace. Puedes deshacerlo.',
    kept: 'Conservaste tu ruleta.',
    refused: (reason) => `No se pudo abrir ese enlace. ${reason}`,
  },

  wheels: {
    title: 'Ruletas guardadas',
    name: 'Guardar esta ruleta como',
    replace: 'Reemplazar',
    load: 'Cargar',
    saveName: 'Guardar nombre',
    modeOn: 'Modo infortunio activado',
    empty: 'Todavía no hay ruletas guardadas.',
    unreadable:
      'No se pueden leer las ruletas guardadas: el almacenamiento de este navegador está bloqueado.',
    renameNamed: (name) => `Nuevo nombre para ${name}`,
    loadNamed: (name) => `Cargar ${name}`,
    editNamed: (name) => `Editar la ruleta guardada ${name}`,
    moveUpNamed: (name) => `Subir la ruleta guardada ${name}`,
    moveDownNamed: (name) => `Bajar la ruleta guardada ${name}`,
    deleteNamed: (name) => `Eliminar la ruleta guardada ${name}`,
    willSave: (name) => `Presiona Enter para guardar la ruleta como "${name}".`,
    willReplace: (name) => `Presiona Enter para reemplazar la ruleta guardada "${name}".`,
    willRename: (name) => `Presiona Enter para cambiar el nombre a "${name}".`,
    saved: (name, misfortune) =>
      `Se guardó "${name}"${misfortune ? ', con el modo infortunio activado' : ''}.`,
    replaced: (name, misfortune) =>
      `Se reemplazó "${name}"${misfortune ? ', con el modo infortunio activado' : ''}. Puedes deshacerlo.`,
    loaded: (name, undoable) => `Se cargó "${name}".${undoable ? ' Puedes deshacerlo.' : ''}`,
    loadedMode: (name, misfortune, undoable) =>
      `Se cargó "${name}". El modo infortunio ahora está ${onOff(misfortune)}.${undoable ? ' Puedes deshacerlo.' : ''}`,
    deleted: (name) => `Se eliminó "${name}". Puedes deshacerlo.`,
    restored: (name) => `Se recuperó "${name}".`,
    renamed: (from, to) => `"${from}" ahora se llama "${to}".`,
    moved: (name, position, of) =>
      `"${name}" pasó a la posición ${String(position)} de ${String(of)}.`,
    optionsBack: 'Tus opciones anteriores están de vuelta.',
    modeBack: (misfortune) => `El modo infortunio vuelve a estar ${onOff(misfortune)}.`,
    optionsAndModeBack: (misfortune) =>
      `Tus opciones anteriores están de vuelta. El modo infortunio vuelve a estar ${onOff(misfortune)}.`,
  },

  files: {
    title: 'Archivos de ruletas',
    export: 'Exportar ruletas',
    choose: 'Importar desde un archivo',
    saving: (wheels, file, someMisfortune) =>
      `Guardando ${wheels === 1 ? '1 ruleta' : `${String(wheels)} ruletas`} en "${file}". Cualquiera que tenga el archivo puede leerlo.${someMisfortune ? ' El modo infortunio no se incluye en el archivo.' : ''}`,
    notSaved: 'Este navegador no pudo guardar el archivo.',
    hiddenName: (name) =>
      `El nombre de "${name}" tiene un carácter oculto, así que no se exportó nada. Elige Editar en esa ruleta, escribe su nombre de nuevo, guárdalo y vuelve a exportar.`,
    hiddenLabel: (name) =>
      `"${name}" tiene una opción con un carácter oculto o nada visible, así que no se exportó nada. Carga esa ruleta, edita o quita la opción, guárdala de nuevo y vuelve a exportar.`,
    nothingToExport: 'Primero guarda una ruleta y luego exporta.',
    unreadableExport: 'No se pueden leer tus ruletas guardadas, así que no se exportó nada.',
    reading: 'Leyendo el archivo…',
    refused: (reason) => `No se pudo importar ese archivo. ${reason}`,
    question: '¿Importar estas ruletas?',
    add: (name) => `Agregar "${name}"`,
    replace: (name) => `Reemplazar "${name}"`,
    weight: (weight) => `(peso ${String(weight)})`,
    paused: '(en pausa)',
    unchanged: (name) => `"${name}" ya está guardada tal cual.`,
    import: 'Importar',
    imported: (counts) =>
      counts === null
        ? 'Puedes deshacerlo.'
        : `Importación lista. Agregadas: ${String(counts.added)}. Reemplazadas: ${String(counts.replaced)}. Puedes deshacerlo.`,
    undone: 'Se deshizo la importación. Tus ruletas guardadas están como antes.',
    notUndone:
      'Tus ruletas guardadas cambiaron después de la importación, así que no se puede deshacer. No se cambió nada.',
    changed:
      'Tus ruletas guardadas cambiaron, así que no se importó nada. Revisa esta nueva vista previa.',
    cancelled: 'No se importó nada.',
    tooMany: ({ wheels }) =>
      `Quedarían más de ${String(wheels)} ruletas guardadas. Elimina algunas primero. No se cambió nada.`,
    unreadableImport: 'No se pueden leer tus ruletas guardadas, así que no se importó nada.',
    nothingNew: 'Todas las ruletas de ese archivo ya están guardadas. No se cambió nada.',
  },

  draws: {
    title: 'Sorteos y equipos',
    note: 'Las opciones en pausa no participan, y no se quita ni se guarda nada.',
    tooFewActive:
      'Para sortear se necesitan dos opciones que no estén en pausa. Reanuda o agrega alguna.',
    tooFew: 'Agrega al menos dos opciones para sortear.',
    waiting: 'Puedes sortear cuando la ruleta se detenga.',
    count: 'Cuántas sortear',
    all: 'Todas, en orden',
    draw: 'Sortear',
    drawAll: (total) => `Sortear el orden de las ${String(total)}`,
    drawSome: (count) => `Sortear ${String(count)}`,
    weights: 'Los pesos cuentan: una opción con más peso tiene más probabilidad de salir antes.',
    short: (total) =>
      `Ahora solo hay ${String(total)} opciones para sortear, así que saldrán todas.`,
    teamCount: 'Cuántos equipos',
    make: 'Formar equipos',
    makeSome: (teams) => `Formar ${String(teams)} equipos`,
    teamWeights:
      'Los equipos no tienen en cuenta los pesos. Sus tamaños difieren en uno como máximo.',
    fewerTeams: (total) =>
      `Ahora solo hay ${String(total)} opciones, así que habrá ${String(total)} equipos.`,
    drawn: (number, count, of) =>
      `Sorteo ${String(number)}: ${String(count)} de ${String(of)} opciones.`,
    drawnTeams: (number, teams, of) =>
      `Sorteo ${String(number)}: ${String(teams)} equipos con ${String(of)} opciones.`,
    place: (place, label) => `${String(place)}, "${label}".`,
    members: (team, labels) => `Equipo ${String(team)}: ${quoted(labels)}.`,
    outdated:
      'Las opciones cambiaron después de este sorteo. Sortea de nuevo para usar las actuales.',
    teams: 'Equipos',
    team: (team) => `Equipo ${String(team)}`,
    order: 'Opciones sorteadas, en orden',
    copy: 'Copiar resultado',
    teamsAsText: (teams) =>
      teams.map((team, i) => `Equipo ${String(i + 1)}: ${team.join(', ')}`).join('\n'),
    copied: 'Resultado copiado.',
    copyRefused: 'Este navegador no permitió copiar. Copia el texto de abajo.',
    byHand: 'Resultado de este sorteo',
  },

  results: {
    title: 'Resultados recientes',
    showFewer: 'Mostrar menos resultados',
    showAll: 'Mostrar todos los resultados',
    counts: 'Cuántas veces',
    times: (count) => `, ${String(count)} ${count === 1 ? 'vez' : 'veces'}`,
    note: (count, max) =>
      `Calculado con ${String(count)} ${count === 1 ? 'giro guardado' : 'giros guardados'} aquí, ${String(max)} como máximo.`,
    newest: 'Más recientes primero',
    empty: 'Todavía no hay giros.',
    clear: 'Borrar historial',
    cleared: 'Se borraron los resultados recientes. Puedes deshacerlo.',
    back: 'Tus resultados recientes están de vuelta.',
  },

  update: {
    title: 'Hay una nueva versión lista',
    news: (warning) => `Hay una nueva versión de Wheel of Misfortune lista. ${warning}`,
    kept: 'Al recargar se pierden Deshacer, lo que hayas escrito o tengas abierto, y cualquier sorteo o equipo en pantalla. Lo que este navegador ha guardado se conserva.',
    notKept:
      'Tus cambios no se están guardando, así que al recargar se pierden, junto con Deshacer y lo que hayas escrito o tengas abierto.',
    waiting: 'Puedes recargar cuando la ruleta se detenga.',
    failed: 'Este navegador no recargó la página. Recárgala tú.',
    reload: 'Recargar ahora',
    later: 'Más tarde',
  },

  help: {
    title: 'Atajos de teclado',
    close: 'Cerrar',
    key: 'Tecla',
    action: 'Qué hace',
    shortcuts: {
      help: { key: '?', where: '', action: 'Mostrar estos atajos' },
      bar: { key: '/', where: '', action: 'Ir a la barra de opciones' },
      spin: { key: 'Espacio', where: 'fuera de campos y botones', action: 'Girar' },
      add: { key: 'Enter', where: 'en la barra', action: 'Agregar las opciones' },
      clear: { key: 'Esc', where: 'en la barra', action: 'Vaciar la barra' },
      saveOption: { key: 'Enter', where: 'al editar una opción', action: 'Guardar el cambio' },
      cancelOption: { key: 'Esc', where: 'al editar una opción', action: 'Cancelar el cambio' },
      saveWheel: { key: 'Enter', where: 'en el campo del nombre', action: 'Guardar o reemplazar' },
      clearName: { key: 'Esc', where: 'en el campo del nombre', action: 'Vaciar el nombre' },
      saveName: {
        key: 'Enter',
        where: 'al cambiar el nombre de una ruleta guardada',
        action: 'Guardar el nuevo nombre',
      },
      cancelName: {
        key: 'Esc',
        where: 'al cambiar el nombre de una ruleta guardada',
        action: 'Cancelar el cambio de nombre',
      },
      cancelImport: {
        key: 'Esc',
        where: 'en la vista previa de la importación',
        action: 'Cancelar la importación',
      },
      leaveView: {
        key: 'Esc',
        where: 'en la vista de presentación',
        action: 'Salir de la vista',
      },
      closeHelp: { key: 'Esc', where: 'en esta lista', action: 'Cerrarla' },
    },
  },
};
