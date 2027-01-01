import photos from './menu-photos.json'

export interface MenuPhoto {
  file: string
  title: string
  source: string
  author: string
  license: string
  licenseUrl: string
  changes: string
}

export const menuPhotos: Record<string, MenuPhoto> = photos

export function dishPhoto(dish: { name: string; photo?: string }, base = './menu/') {
  if (dish.photo === 'none') return undefined
  if (dish.photo) return dish.photo
  const photo = menuPhotos[dish.name]
  return photo ? base + photo.file : undefined
}
