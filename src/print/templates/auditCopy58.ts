import { layout } from './layout'
import type { Shop } from '../../shared/model'
import type { Bill } from '../../shared/bill'
export const auditCopy58 = (b: Bill, s: Shop, duplicate: boolean) =>
  layout(58, 'auditCopy', b, s, duplicate)
