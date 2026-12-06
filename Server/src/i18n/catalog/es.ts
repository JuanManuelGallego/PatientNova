export const es = {
  zoneUtc: 'hora UTC',
  zonePlace: (place: string) => `hora de ${place}`,
  zonePlaces: {
    'America/Bogota': 'Colombia',
    'America/Lima': 'Perú',
    'America/Guayaquil': 'Ecuador',
    'America/Caracas': 'Venezuela',
    'America/La_Paz': 'Bolivia',
    'America/Santiago': 'Chile',
    'America/Sao_Paulo': 'Brasil',
    'America/Argentina/Buenos_Aires': 'Argentina',
    'America/Mexico_City': 'Ciudad de México',
    'America/New_York': 'Nueva York',
    'America/Chicago': 'Chicago',
    'America/Denver': 'Denver',
    'America/Los_Angeles': 'Los Ángeles',
    'Europe/Madrid': 'España',
    'Europe/London': 'Londres',
  } as Record<string, string>,
};

export type Catalog = typeof es;
