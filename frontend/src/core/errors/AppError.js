/** Az alkalmazás hibahierarchiája (keretrendszer-független). */
export class AppError extends Error {
  constructor(message, { cause } = {}) {
    super(message, { cause });
    this.name = this.constructor.name;
  }
}

/** A backend hibás státuszkóddal válaszolt. */
export class ApiError extends AppError {
  constructor(message, { status, code = 'api_error', cause } = {}) {
    super(message, { cause });
    this.status = status;
    this.code = code;
  }

  get isNotFound() {
    return this.status === 404;
  }
}

/** A backend nem érhető el (nincs elindítva, hálózati hiba vagy időtúllépés). */
export class NetworkError extends AppError {}

/** A válasz szerkezete nem az, amit a leképező vár. */
export class ValidationError extends AppError {}
