// Blurs the top and bottom edge of a poster, where the actor's name is often printed (a spoiler).
const BANDS = [['top-0', 'bottom'], ['bottom-0', 'top']];

export default function NameBands() {
  return BANDS.map(([edge, fadeTo]) => (
    <div
      key={edge}
      className={`absolute inset-x-0 ${edge} pointer-events-none`}
      style={{ height: '13%', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', background: `linear-gradient(to ${fadeTo}, rgba(9,9,11,0.5), rgba(9,9,11,0))` }}
    />
  ));
}
