export interface FavoriteSongEntry {
  id: string
  title: string
  artist: string
  album: string
  durationSec: number
  note: string
  coverUrl: string | null
  spotifyTrackId: string | null
  previewUrl: string | null
  externalUrl: string | null
  isPlaceholder?: boolean
}

export const FAVORITE_SONGS: FavoriteSongEntry[] = [
  {
    id: 'fav-01',
    title: 'Night , Blooming Jasmine .',
    artist: 'fakemink',
    album: '',
    durationSec: 30,
    note: '',
    coverUrl: 'https://image-cdn-fa.spotifycdn.com/image/ab67616d0000b2732822c6fa1d20afb002e5417f',
    spotifyTrackId: '4WKUmjoUeYkzyoEvTbiVdW',
    previewUrl: 'https://p.scdn.co/mp3-preview/4f246d8fc7f8c84b937bd8fbe22db8c2bc3327e1',
    externalUrl: 'https://open.spotify.com/album/5bajUbQGZ7f98jo1gfX0hc',
    isPlaceholder: false,
  },
  {
    id: 'fav-02',
    title: 'addiction - Slowed',
    artist: 'LONOWN, Asenssia',
    album: 'addiction',
    durationSec: 30,
    note: '',
    coverUrl: 'https://image-cdn-fa.spotifycdn.com/image/ab67616d0000b273af2854eb13b61c21e474018a',
    spotifyTrackId: '5xyzb5BEgTq9sgxxnoNIqT',
    previewUrl: 'https://p.scdn.co/mp3-preview/abf73e6e62572b5158b2f772fadb8dbe30f11161',
    externalUrl: 'https://open.spotify.com/track/5xyzb5BEgTq9sgxxnoNIqT',
    isPlaceholder: false,
  },
  {
    id: 'fav-03',
    title: 'Ready To Go',
    artist: 'PureSnow',
    album: 'Revelation',
    durationSec: 30,
    note: '',
    coverUrl: 'https://image-cdn-fa.spotifycdn.com/image/ab67616d0000b273497366e93e4b8e61cbcd4b48',
    spotifyTrackId: '3M5MPFHlAJu3Upjhgy7ksa',
    previewUrl: 'https://p.scdn.co/mp3-preview/2834e7d63cbc2819e4870d3605bcd99606914240',
    externalUrl: 'https://open.spotify.com/track/3M5MPFHlAJu3Upjhgy7ksa',
    isPlaceholder: false,
  },
  {
    id: 'fav-04',
    title: 'REMIND ME',
    artist: 'Chase Atlantic',
    album: '',
    durationSec: 30,
    note: '',
    coverUrl: 'https://image-cdn-fa.spotifycdn.com/image/ab67616d0000b273c709725dc1e733716edb8486',
    spotifyTrackId: '7hWVFCk6UZf8Pjywuemi6l',
    previewUrl: 'https://p.scdn.co/mp3-preview/6133dbaa13cdea71086b143ee48a549e76b1f639',
    externalUrl: 'https://open.spotify.com/track/7hWVFCk6UZf8Pjywuemi6l',
    isPlaceholder: false,
  },
  {
    id: 'fav-05',
    title: 'first love theory',
    artist: 'usedcvnt',
    album: "the world doesn't care",
    durationSec: 30,
    note: '',
    coverUrl: 'https://image-cdn-ak.spotifycdn.com/image/ab67616d0000b2730660d2ff59ea964e06496199',
    spotifyTrackId: '1qyVIe9T5ZY1xNoStJQboy',
    previewUrl: 'https://p.scdn.co/mp3-preview/bb4b6ad46a254f8979f93bfe9da86b17854772a7',
    externalUrl: 'https://open.spotify.com/track/1qyVIe9T5ZY1xNoStJQboy',
    isPlaceholder: false,
  },
  {
    id: 'fav-06',
    title: '143 ways to lose urself',
    artist: 'usedcvnt',
    album: 'ultraviolet',
    durationSec: 30,
    note: '',
    coverUrl: 'https://image-cdn-ak.spotifycdn.com/image/ab67616d0000b27308653b43bdf9f4a8e0c6213f',
    spotifyTrackId: '0WVwOSGn9J8Ccq5wuBDLmJ',
    previewUrl: 'https://p.scdn.co/mp3-preview/e3fb485f1087507035a90bb6dd6785aef4e1601f',
    externalUrl: 'https://open.spotify.com/track/0WVwOSGn9J8Ccq5wuBDLmJ',
    isPlaceholder: false,
  },
]
