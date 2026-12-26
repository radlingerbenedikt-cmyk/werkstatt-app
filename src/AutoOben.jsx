/** Auto von oben, Farbe über die Klasse (status) */
export default function AutoOben({ status }) {
  return (
    <svg className={`auto-oben s-${status}`} viewBox="0 0 60 116" aria-hidden="true">
      <path className="rad" d="M5 20h6v18H5zM49 20h6v18h-6zM5 78h6v18H5zM49 78h6v18h-6z" />
      <path className="lack" d="M30 3c13 0 19 5 20 15l2 26v40l-2 19c-1 7-8 10-20 10S11 110 10 103L8 84V44l2-26C11 8 17 3 30 3z" />
      <path className="glas" d="M14 41c4-6 28-6 32 0l-3 10H17zM17 88h26l3 9c-6 5-26 5-32 0z" />
      <path className="glas" d="M11.500 46l3.500 9v26l-3 7zM48.500 46L45 55v26l3 7z" />
      <path className="linie" d="M18 9c-2 8-2 17-2 25M42 9c2 8 2 17 2 25" />
    </svg>
  )
}
