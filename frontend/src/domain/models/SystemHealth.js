export const COMPONENT_STATE = Object.freeze({ live: 'live', onCall: 'on_call', offline: 'offline' });

export class SystemComponent {
  constructor({ id, name, state, detail }) {
    Object.assign(this, { id, name, state, detail });
    Object.freeze(this);
  }

  get stateLabel() {
    if (this.state === COMPONENT_STATE.live) return 'LIVE';
    if (this.state === COMPONENT_STATE.onCall) return 'ON CALL';
    return 'OFFLINE';
  }

  /** Nem élő komponens: a részletet (pl. melyik ticker akadt el) ki kell írni, nem elég a tooltip. */
  get needsAttention() {
    return this.state !== COMPONENT_STATE.live && Boolean(this.detail);
  }
}

export class SystemHealth {
  constructor({ status, version, linked, components }) {
    Object.assign(this, { status, version, linked, components });
    Object.freeze(this);
  }

  get isHealthy() {
    return this.status === 'ok';
  }
}
