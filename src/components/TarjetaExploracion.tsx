import type { Carrera } from '../lib/types.ts';
import { cardArt } from '../lib/assets.ts';
import { formatSoles } from '../lib/utils/format.ts';

export function TarjetaExploracion({ carrera }: { carrera: Carrera }) {
  const arte = cardArt(carrera.id);
  return (
    <div className="explora-carta">
      <span className="explora-carta__arte" style={{ background: carrera.color }}>
        {arte ? <img src={arte} alt="" loading="lazy" draggable={false} /> : carrera.id}
      </span>
      <strong>{carrera.nombre}</strong>
      <span>{carrera.area}</span>
      <span>
        {formatSoles(carrera.pension_min)} – {formatSoles(carrera.pension_max)}
      </span>
    </div>
  );
}
