import { layout } from './layout'
import type { Shop } from '../../shared/model'
import type { Bill } from '../../shared/bill'
export const customer80 = (b: Bill, s: Shop, duplicate: boolean) =>
  layout(80, 'customer', b, s, duplicate)
