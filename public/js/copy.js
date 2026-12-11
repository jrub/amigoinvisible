// Every text the app shows, in one place so it can be reviewed and changed
// without touching the screens. Names come from the group, never hardcoded.

const list = (names) => new Intl.ListFormat('es', { type: 'conjunction' }).format(names);

// The start of a long text, to name it without repeating all of it.
const shorten = (text) => (text.length > 20 ? `${text.slice(0, 18).trimEnd()}…` : text);

const limitsSentence = ({ min, max }) => {
  if (min !== null && max !== null) return `unos límites de ${min} a ${max} €`;
  return min !== null ? `un mínimo de ${min} €` : `un máximo de ${max} €`;
};

export const copy = {
  loading: 'Cargando…',

  noLink: {
    title: 'Amigo invisible',
    body: '¿Te han invitado a un amigo invisible? Entra con el enlace de su grupo.',
    organize: '¿Quieres organizar uno?',
    steps: [
      { icon: '🎁', text: 'Creas el grupo y mandas su enlace por WhatsApp.' },
      { icon: '📱', text: 'Cada persona entra con su móvil y dice qué le gustaría.' },
      { icon: '🤫', text: 'La app hace el sorteo y nadie sabe quién regala a quién.' },
    ],
    create: 'Crear un grupo',
    needsKey: 'Necesitarás la clave de este sitio.',
  },
  brokenLink: {
    title: 'Este enlace no funciona',
    body: 'Puede que se haya copiado incompleto. Pide que te lo reenvíen.',
  },
  groupGone: {
    title: 'Este grupo ya no existe',
    body: 'Pide a quien organiza un enlace nuevo.',
  },
  offline: {
    title: 'No hay conexión',
    body: 'Comprueba que tienes internet e inténtalo otra vez.',
    retry: 'Intentar otra vez',
  },
  error: {
    title: 'Algo ha fallado',
    body: 'Cierra esta página y vuelve a abrir el enlace. Si sigue sin funcionar, prueba con otro navegador.',
  },
  back: 'Atrás',
  password: {
    show: 'Mostrar lo escrito',
    hide: 'Ocultar lo escrito',
  },

  whoAreYou: {
    title: '¿Quién eres?',
    ownPhone: 'Cada uno con su propio móvil: si entras por otra persona, luego no podrá entrar desde el suyo.',
    taken: 'ya ha entrado',
  },
  confirm: {
    title: (name) => `¿Eres ${name}?`,
    body: (name) => `Este móvil quedará como el de ${name}.`,
    yes: 'Sí',
    no: 'No',
  },
  taken: {
    title: (name) => `${name} ya ha entrado desde otro móvil`,
    body: (name, organizer) => `Si eres ${name}, pide a ${organizer} que te desbloquee y vuelve a abrir el enlace.`,
    bodyOrganizer: (name) => `Si eres ${name}, entra en Organizar y desbloquéate.`,
  },
  step: (number, total) => `Paso ${number} de ${total}`,
  budget: {
    title: '¿Qué rango de dinero crees que deberíamos poner para el regalo?',
    min: 'Mínimo (€)',
    max: 'Máximo (€)',
    next: 'Siguiente',
    missing: 'Escribe el mínimo y el máximo.',
    wholeEuros: 'Solo números enteros, sin céntimos.',
    inverted: 'El mínimo no puede ser mayor que el máximo.',
    joke: {
      // One at random, depending on which side the amount went over.
      titles: {
        high: ['¿Eso es un regalo o una hipoteca? 😄', 'Alguien se ha venido arriba…', 'Tranquilo, que no es la lotería'],
        low: ['¿Con eso llega para el papel de regalo? 😄', 'Alguien se ha quedado corto…', 'Con eso no llega ni para pañuelos'],
      },
      before: 'El rango final será la',
      word: 'mediana',
      after: (tooHigh, limits) => `, por lo que un valor tan ${tooHigh ? 'alto' : 'bajo'} desfasaría mucho. La persona organizadora ha puesto ${limitsSentence(limits)}.`,
      ok: 'Vale, lo cambio',
    },
  },
  wishes: {
    title: '¿Qué te gustaría que te regalaran?',
    label: (number) => `Deseo ${number}`,
    hint: 'Si quieres, pega un enlace.',
    add: 'Añadir otro deseo',
    send: 'Enviar',
    sending: 'Enviando…',
    missing: 'Escribe al menos un deseo.',
    failed: 'No se ha podido enviar. Inténtalo otra vez.',
  },
  home: {
    greeting: (name) => `Hola, ${name}`,
    reveal: 'Ver a quién le regalas',
    revealAgain: '¿Recuerdas a quién le regalas? 🤫',
    givesTo: 'Le regalas a',
    wishesOf: (name) => `Lo que le gustaría a ${name}`,
    noWishes: 'Todavía no lo ha dicho. Cuando lo diga, aparecerá aquí. Vuelve a abrir el enlace del grupo más tarde.',
    unreadable: 'No se han podido leer los deseos.',
    range: 'Precio orientativo',
    rangeValue: (min, max) => (min === max ? `${min} €` : `De ${min} a ${max} €`),
    unknown: ['De ', ' a ', ' €'],
    tooFew: (answered, total) => `Se verá cuando hayan contestado al menos 3 personas. Van ${answered} de ${total}.`,
    partial: (answered, total) => `Provisional: van ${answered} de ${total} respuestas. Se actualizará según contesten los demás.`,
    complete: 'Ya han contestado todos. Es el término medio de lo que habéis propuesto.',
    ownWishes: 'Tus deseos',
    edit: 'Cambiar',
    editLabel: 'Cambiar mis deseos',
    organize: 'Organizar',
  },

  openLink: {
    title: '¿Abrir este enlace?',
    goesTo: 'Lleva a',
    warning: (author) => `Lo ha escrito ${author}. Ábrelo solo si te fías: algunos enlaces llevan a páginas engañosas.`,
    open: 'Abrir',
    cancel: 'Cancelar',
  },

  siteKey: {
    title: 'Clave del sitio',
    body: 'Para crear u organizar un grupo necesitas la clave de este sitio.',
    label: 'Clave',
    enter: 'Entrar',
    wrong: 'La clave no es correcta.',
    cancel: 'Volver',
  },
  create: {
    title: 'Crear un amigo invisible',
    groupName: 'Nombre del grupo',
    groupNameHint: 'Por ejemplo: Familia 2026',
    yourName: 'Tu nombre',
    takePart: 'Yo también participo',
    people: 'Participantes',
    peopleHint: 'Un nombre por línea.',
    couples: 'Parejas que no se regalan entre sí',
    couplesHint: 'Opcional. Toca dos personas para emparejarlas.',
    pickPartner: (name) => `Ahora toca a la pareja de ${name}.`,
    removePair: (a, b) => `Quitar la pareja ${a} y ${b}`,
    peopleFirst: 'Escribe primero los participantes.',
    limits: 'Límites de precio',
    limitsHint: 'Opcional. Nadie los verá, salvo quien se salga de ellos.',
    review: 'Revisar',
    errors: {
      groupName: 'Escribe el nombre del grupo (hasta 40 caracteres).',
      yourName: 'Escribe tu nombre (hasta 25 letras).',
      tooFew: 'Hacen falta al menos 3 participantes.',
      tooMany: 'Como mucho, 30 participantes.',
      tooLong: (name) => `«${shorten(name)}» es demasiado largo: como mucho 25 letras.`,
      limits: 'Los límites son euros enteros, y el mínimo no puede ser mayor que el máximo.',
      duplicate: (name) => `${name} está repetido. Si hay dos personas con el mismo nombre, añade una inicial.`,
    },
  },
  review: {
    title: 'Revisa el grupo',
    organizer: 'Organiza',
    people: (count) => `${count} participantes`,
    names: (names) => `${list(names)}.`,
    noCouples: 'Ninguna',
    limitsValue: ({ min, max }) => {
      if (min !== null && max !== null) return `De ${min} a ${max} €`;
      if (min !== null) return `Desde ${min} €`;
      return max !== null ? `Hasta ${max} €` : 'Sin límites';
    },
    create: 'Crear el grupo',
    creating: 'Creando…',
    fix: 'Corregir',
    impossible: (stuck, options) => (options.length === 0
      ? `${list(stuck)} no ${stuck.length === 1 ? 'puede' : 'pueden'} regalar a nadie. Quita alguna pareja.`
      : `${list(stuck)} solo ${stuck.length === 1 ? 'puede' : 'pueden'} regalar a ${list(options)}: no hay opciones suficientes. Quita alguna pareja.`),
    failed: 'No se ha podido crear el grupo. Inténtalo otra vez.',
  },
  created: {
    title: 'Grupo creado',
    body: 'Comparte este enlace en el chat. Es el mismo para todos.',
    copy: 'Copiar enlace',
    copied: 'Enlace copiado',
    copyByHand: 'Mantén pulsado el enlace para copiarlo.',
    whatsapp: 'Enviar por WhatsApp',
    message: (organizer, name, link) => `${organizer} os invita al amigo invisible «${name}» 🎁 ¡Entra y participa!\n${link}`,
    organizeTitle: 'Tu enlace para organizar',
    organizeBody: 'Guárdalo y no lo compartas. Con él ves quién falta por contestar y puedes desbloquear a alguien. Te pedirá la clave del sitio.',
    copyOrganize: 'Copiar enlace para organizar',
    goToGroup: 'Ir al grupo',
  },
  organize: {
    title: 'Organizar',
    progress: (answered, total) => `Han respondido ${answered} de ${total}.`,
    missing: 'Faltan:',
    allAnswered: 'Han respondido todos.',
    answered: 'Ha respondido',
    joined: 'Ha entrado, sin responder',
    notJoined: 'No ha entrado',
    unlock: (name) => `Desbloquear a ${name}`,
    unlockTitle: (name) => `¿Desbloquear a ${name}?`,
    unlockBody: 'Tendrá que volver a tocar su nombre.',
    unlockYes: 'Desbloquear',
    unlockNo: 'Cancelar',
  },
};
