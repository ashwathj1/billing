import { DB, settings } from '../db'
import { User } from '../../shared/model'
export type Session = { db: DB; user?: User; lastActive?: number }
export function expire(c: Session) {
  if (
    c.user?.role === 'biller' &&
    c.lastActive !== undefined &&
    Date.now() - c.lastActive >= settings(c.db).idle * 60000
  ) {
    delete c.user
    return true
  }
  return false
}
