import { existsSync } from 'node:fs';

/** Select an existing build artifact without compressing on the request thread. */
export function selectStaticVariant(file, acceptEncoding = '') {
  const accepted = new Map(acceptEncoding.split(',').filter(Boolean).map((part) => {
    const [name, ...parameters] = part.trim().toLowerCase().split(';');
    const qualityParameter = parameters.find((parameter) => parameter.trim().startsWith('q='));
    const quality = qualityParameter ? Number(qualityParameter.trim().slice(2)) : 1;
    return [name.trim(), Number.isFinite(quality) && quality >= 0 && quality <= 1 ? quality : 0];
  }));
  const choices = [{ encoding: 'br', extension: 'br' }, { encoding: 'gzip', extension: 'gz' }]
    .map((choice) => ({ ...choice, quality: accepted.get(choice.encoding) ?? accepted.get('*') ?? 0 }))
    .filter((choice) => choice.quality > 0 && existsSync(`${file}.${choice.extension}`))
    .sort((a, b) => b.quality - a.quality);
  if (choices.length) return { file: `${file}.${choices[0].extension}`, encoding: choices[0].encoding };
  const identityQuality = accepted.get('identity') ?? (accepted.get('*') === 0 ? 0 : 1);
  return identityQuality > 0 ? { file, encoding: null } : null;
}
