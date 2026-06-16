/**
 * Entidad de Dominio: Nodo
 * Representa un nodo solar en el sistema. Es un tipo puro sin dependencias externas.
 * La capa de dominio NO conoce PostgreSQL, Express ni ningún framework.
 */
export interface Nodo {
  id: string;
  nombre: string;
  ubicacion: string;
  version_fw: string;
}

export type CreateNodoDto = Omit<Nodo, 'id'>;
