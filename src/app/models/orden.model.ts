export interface ItemOrden {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
}

export type EstadoOrden = 'Pendiente' | 'En curso' | 'Finalizada' | 'Cobrada';

export interface OrdenTrabajo {
  id: string;
  fecha: Date;
  cliente: string;
  direccion: string;
  telefono: string;
  descripcion: string;
  items: ItemOrden[];
  materiales: ItemOrden[];
  total: number;
  estado: EstadoOrden;
  fechaFinalizada?: Date;
}
