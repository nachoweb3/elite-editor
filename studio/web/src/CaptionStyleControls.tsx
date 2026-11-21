import {CAPTION_FONTS,CAPTION_PRESETS,captionAppearance} from '../../shared/captions.mjs';
import type {Settings} from './types';
import './captions.css';

export function CaptionStyleControls({settings,onChange}:{settings:Settings;onChange:(change:Partial<Settings>)=>void}) {
  const brand = settings.authoring?.brand;
  const styled = brand?.applyCaptions ? {...settings,captionFont:brand.font,captionAccent:brand.accent} : settings;
  const look = captionAppearance(styled,1080,1920);
  return <>
    <div className="caption-style-grid" role="group" aria-label="Estilos de subtítulos">
      {CAPTION_PRESETS.map(preset => {
        const font = CAPTION_FONTS.find(font => font.id === preset.font)!;
        return <button key={preset.id} type="button" className="caption-style-card"
          aria-pressed={preset.id === settings.subtitle}
          onClick={() => onChange({subtitle:preset.id,captionFont:'',captionAccent:'',captionMode:'',captionScale:1})}>
          <span className="caption-sample" aria-hidden="true" style={{fontFamily:'caption-' + font.id,fontWeight:font.weight}}>Aa</span>
          <small>{preset.label}</small>
        </button>;
      })}
    </div>
    <span className="caption-preview-sample" aria-hidden="true" style={{
      color:look.color,fontFamily:'caption-' + look.font.id,fontWeight:look.font.weight,
      textTransform:look.upper ? 'uppercase' : undefined,
    }}>Tu historia <span style={{color:look.mode === 'word' ? look.accent : undefined}}>empieza</span> aquí</span>
    <label className="lib-label">Fuente
      <select className="lib-select" value={styled.captionFont || ''} disabled={brand?.applyCaptions} onChange={e => onChange({captionFont:e.target.value})}>
        <option value="">Fuente del estilo</option>
        {CAPTION_FONTS.map(font => <option key={font.id} value={font.id}>{font.family}</option>)}
      </select>
    </label>
    <label className="lib-label">Resaltado
      <select className="lib-select" value={look.mode} onChange={e => onChange({captionMode:e.target.value})}>
        <option value="word">Palabra hablada</option>
        <option value="phrase">Frase completa</option>
      </select>
    </label>
    {look.mode === 'word' && <label className="lib-label">Color de énfasis
      <input type="color" disabled={brand?.applyCaptions} value={look.accent} onChange={e => onChange({captionAccent:e.target.value})}/>
    </label>}
    {brand?.applyCaptions&&<p className="lib-hint">La fuente y el color se ajustan en Kit de marca.</p>}
    <label className="lib-label">Tamaño
      <select className="lib-select" value={settings.captionScale ?? 1} onChange={e => onChange({captionScale:Number(e.target.value)})}>
        <option value={.8}>Pequeño</option><option value={1}>Mediano</option>
        <option value={1.15}>Grande</option><option value={1.35}>Muy grande</option>
      </select>
    </label>
    <label className="lib-label">Posición
      <select className="lib-select" value={settings.subtitlePosition} onChange={e => onChange({subtitlePosition:e.target.value})}>
        <option value="top">Arriba</option><option value="bottom">Abajo</option>
      </select>
    </label>
  </>;
}
