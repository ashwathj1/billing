import { layout } from './layout'
import type { Shop } from '../../shared/model'
import type { Bill } from '../../shared/bill'
export const kitchen80 = (b: Bill, s: Shop, duplicate: boolean) =>
  layout(80, 'kitchen', b, s, duplicate)
