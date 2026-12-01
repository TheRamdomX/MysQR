import Constants from 'expo-constants';
import { Platform } from 'react-native';

// URL base del backend (Traefik). Se resuelve en este orden:
//   1. EXPO_PUBLIC_API_URL, si está definida (p. ej. un backend remoto).
//   2. La IP de la máquina que sirve el bundle de Expo (hostUri), que en
//      desarrollo con Expo Go es la misma que corre el backend en Docker.
//   3. En web, el host desde el que se abrió la página.
//   4. localhost como último recurso.
const API_PORT = 8088;

function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, '');

  // hostUri tiene la forma "192.168.1.10:8081" (o un dominio de túnel).
  const hostUri = Constants.expoConfig?.hostUri;
  const devHost = hostUri?.split(':')[0];
  if (devHost) return `http://${devHost}:${API_PORT}`;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `http://${window.location.hostname}:${API_PORT}`;
  }

  return `http://localhost:${API_PORT}`;
}

export const API_URL = resolveApiUrl();
