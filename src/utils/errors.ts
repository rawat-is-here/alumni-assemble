class app_ka_error extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

class bad_error extends app_ka_error {
  constructor(message = 'Bad request', details?: unknown) {
    super(message, 400, details);
  }
}

class unauth_error extends app_ka_error {
  constructor(message = 'Unauthorized', details?: unknown) {
    super(message, 401, details);
  }
}

class forb_erorr extends app_ka_error {
  constructor(message = 'Forbidden', details?: unknown) {
    super(message, 403, details);
  }
}

class notf_error extends app_ka_error {
  constructor(message = 'Not found', details?: unknown) {
    super(message, 404, details);
  }
}

class conflict_error extends app_ka_error {
  constructor(message = 'Conflict', details?: unknown) {
    super(message, 409, details);
  }
}

export {
  app_ka_error,
  bad_error,
  unauth_error,
  forb_erorr,
  notf_error,
  conflict_error,
};
