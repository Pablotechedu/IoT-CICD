import { INodoRepository } from '../../domain/repositories/INodoRepository';
import { Nodo, CreateNodoDto } from '../../domain/entities/Nodo';

/**
 * Servicio de Nodos — Capa de Aplicación.
 * Contiene la lógica de negocio pura para la gestión de nodos.
 * REGLA ARQUITECTÓNICA: No contiene SQL ni referencias a ninguna tecnología de BD.
 * Recibe el repositorio por INYECCIÓN DE DEPENDENCIAS en el constructor,
 * dependiendo del contrato (INodoRepository) y nunca de la implementación concreta.
 */
export class NodoService {
  constructor(private readonly nodoRepository: INodoRepository) {}

  async getAllNodos(): Promise<Nodo[]> {
    return this.nodoRepository.findAll();
  }

  async getNodoById(id: string): Promise<Nodo> {
    const nodo = await this.nodoRepository.findById(id);
    if (!nodo) {
      throw new Error(`Nodo con id "${id}" no encontrado.`);
    }
    return nodo;
  }

  async createNodo(data: CreateNodoDto): Promise<Nodo> {
    if (!data.nombre || !data.ubicacion || !data.version_fw) {
      throw new Error('Los campos nombre, ubicacion y version_fw son obligatorios.');
    }
    return this.nodoRepository.create(data);
  }

  async deleteNodo(id: string): Promise<void> {
    const nodo = await this.nodoRepository.findById(id);
    if (!nodo) {
      throw new Error(`Nodo con id "${id}" no encontrado.`);
    }
    await this.nodoRepository.delete(id);
  }
}
