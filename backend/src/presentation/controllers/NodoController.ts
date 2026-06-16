import { Request, Response, NextFunction } from 'express';
import { NodoService } from '../../application/services/NodoService';
import { CreateNodoDto } from '../../domain/entities/Nodo';

/**
 * Controlador de Nodos — Capa de Presentación.
 * Recibe el NodoService por INYECCIÓN DE DEPENDENCIAS en el constructor.
 * Su única responsabilidad: traducir HTTP → Servicio → HTTP Response.
 * No contiene lógica de negocio ni SQL.
 */
export class NodoController {
  constructor(private readonly nodoService: NodoService) {
    // Binding explícito para mantener el contexto 'this' en los handlers
    this.getAll = this.getAll.bind(this);
    this.getById = this.getById.bind(this);
    this.create = this.create.bind(this);
    this.remove = this.remove.bind(this);
  }

  async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const nodos = await this.nodoService.getAllNodos();
      res.status(200).json({ data: nodos });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const nodo = await this.nodoService.getNodoById(req.params.id);
      res.status(200).json({ data: nodo });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const dto: CreateNodoDto = {
        nombre: req.body.nombre,
        ubicacion: req.body.ubicacion,
        version_fw: req.body.version_fw,
      };
      const nodo = await this.nodoService.createNodo(dto);
      res.status(201).json({ data: nodo });
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.nodoService.deleteNodo(req.params.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
