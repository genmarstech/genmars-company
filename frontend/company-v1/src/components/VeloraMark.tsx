/** Velora's app mark: a deep green tile with a leaf-shaped V. */
export function VeloraMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="velora-mark">
      <rect width="40" height="40" rx="10" fill="#2f4a3b" />
      <path
        d="M11 11.5c4.2.6 7.4 3.6 9 9.8 1.6-6.2 4.8-9.2 9-9.8-.4 8.6-3.6 14.6-9 17.4-5.4-2.8-8.6-8.8-9-17.4z"
        fill="#f4f1ea"
      />
      <path d="M20 21.3v7.2" stroke="#2f4a3b" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
