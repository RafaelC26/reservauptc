/**
 * Reloj del sistema en zona horaria de Colombia. Se inyecta en los servicios
 * para poder controlar el "ahora" en las pruebas automatizadas.
 */
export class Reloj {
  constructor(timeZone = 'America/Bogota') {
    this.formato = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    });
  }

  /** @returns {{fecha: string, hora: number}} */
  ahora() {
    const p = Object.fromEntries(this.formato.formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
  }
}

/** Reloj fijo para pruebas. */
export class RelojFijo {
  constructor(fecha, hora) {
    this.valor = { fecha, hora };
  }

  ahora() {
    return { ...this.valor };
  }
}
