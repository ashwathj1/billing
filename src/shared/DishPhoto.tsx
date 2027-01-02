import React, { useState } from 'react'
import { dishPhoto, menuPhotos } from './menuPhotos'

export function DishPhoto({ dish, base, style }: {
  dish: { name: string; photo?: string }
  base?: string
  style?: React.CSSProperties
}) {
  const src = dishPhoto(dish, base)
  const [failed, setFailed] = useState<string>()
  if (!src || src === failed) return null
  return <img src={src} alt={dish.name} loading="lazy" style={style} onError={() => setFailed(src)} />
}

export function PhotoCredits() {
  return <details style={{ fontSize: 11, margin: '4px 12px', color: '#536b65' }}>
    <summary style={{ cursor: 'pointer' }}>Menu photo credits</summary>
    <div style={{ maxHeight: 220, overflowY: 'auto', padding: 8 }}>
      <p>Reference photographs; presentation and portions may vary. Client uploads replace these photos. Wikimedia previews are unmodified; the menu crops them to fit.</p>
      {Object.entries(menuPhotos).map(([dish, photo]) => <p key={dish}>
        <strong>{dish}</strong> — {photo.author}. <a href={photo.source} target="_blank" rel="noreferrer">{photo.title}</a> · <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a>
      </p>)}
    </div>
  </details>
}
