/** Kleines Schild am Mauszeiger oder Finger, solange gezogen wird */
export default function ZugSchild({ zug }) {
  return zug && <div className="zug-schild" aria-hidden="true">{zug.name}{zug.text && <small>{zug.text}</small>}</div>
}
