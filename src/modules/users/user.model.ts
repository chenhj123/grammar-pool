/** The learner, as the application sees them: never the password hash. */
export interface User {
  id: string;
  email: string;
  displayName: string;
  /** IANA time zone, e.g. `Asia/Shanghai`. */
  timezone: string;
  createdAt: Date;
}

/** Time zone given to a learner who names none. */
export const DEFAULT_TIME_ZONE = 'Asia/Shanghai';
