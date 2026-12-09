import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators } from '@angular/forms';
import { OrdenService } from '../../services/orden.service';
import { PdfService } from '../../services/pdf.service';
import { OrdenTrabajo, EstadoOrden } from '../../models/orden.model';

@Component({
  selector: 'app-ordenes',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './ordenes.component.html',
  styleUrl: './ordenes.component.scss'
})
export class OrdenesComponent implements OnInit {
  private fb = inject(FormBuilder);
  private servicio = inject(OrdenService);
  private pdf = inject(PdfService);

  readonly ESTADOS: EstadoOrden[] = ['Pendiente', 'En curso', 'Finalizada', 'Cobrada'];

  ordenes = signal<OrdenTrabajo[]>([]);
  mostrarFormulario = signal(false);
  ordenEditando = signal<OrdenTrabajo | null>(null);
  ordenGuardada = signal<OrdenTrabajo | null>(null);
  showModal = signal(false);
  ordenAEliminar = signal<OrdenTrabajo | null>(null);
  showModalEliminar = signal(false);
  submitting = signal(false);
  submittingEliminacion = signal(false);
  loading = signal(true);
  errorMsg = signal<string | null>(null);

  formulario: FormGroup = this.fb.group({
    cliente: ['', Validators.required],
    direccion: ['', Validators.required],
    telefono: [''],
    descripcion: ['', Validators.required],
    items: this.fb.array([]),
    materiales: this.fb.array([])
  });

  get itemsArray(): FormArray {
    return this.formulario.get('items') as FormArray;
  }

  get materialesArray(): FormArray {
    return this.formulario.get('materiales') as FormArray;
  }

  ngOnInit() {
    this.actualizarOrdenes();
  }

  async actualizarOrdenes() {
    this.loading.set(true);
    this.ordenes.set(await this.servicio.getOrdenes());
    this.loading.set(false);
  }

  private nuevoItem(): FormGroup {
    return this.fb.group({
      descripcion: ['', Validators.required],
      cantidad: [1, [Validators.required, Validators.min(0.01)]],
      precioUnitario: [0, [Validators.required, Validators.min(0)]]
    });
  }

  agregarItem(array: FormArray) {
    array.push(this.nuevoItem());
  }

  quitarItem(array: FormArray, index: number) {
    array.removeAt(index);
  }

  subtotal(array: FormArray): number {
    return array.controls.reduce((sum, c) => {
      const v = c.value;
      return sum + (v.cantidad || 0) * (v.precioUnitario || 0);
    }, 0);
  }

  total(): number {
    return this.subtotal(this.itemsArray) + this.subtotal(this.materialesArray);
  }

  nuevaOrden() {
    this.ordenEditando.set(null);
    this.formulario.reset({ cliente: '', direccion: '', telefono: '', descripcion: '' });
    this.itemsArray.clear();
    this.materialesArray.clear();
    this.agregarItem(this.itemsArray);
    this.mostrarFormulario.set(true);
  }

  editarOrden(orden: OrdenTrabajo) {
    this.ordenEditando.set(orden);
    this.itemsArray.clear();
    this.materialesArray.clear();
    orden.items.forEach(i => this.itemsArray.push(this.fb.group({
      descripcion: [i.descripcion, Validators.required],
      cantidad: [i.cantidad, [Validators.required, Validators.min(0.01)]],
      precioUnitario: [i.precioUnitario, [Validators.required, Validators.min(0)]]
    })));
    orden.materiales.forEach(m => this.materialesArray.push(this.fb.group({
      descripcion: [m.descripcion, Validators.required],
      cantidad: [m.cantidad, [Validators.required, Validators.min(0.01)]],
      precioUnitario: [m.precioUnitario, [Validators.required, Validators.min(0)]]
    })));
    this.formulario.patchValue({
      cliente: orden.cliente,
      direccion: orden.direccion,
      telefono: orden.telefono,
      descripcion: orden.descripcion
    });
    this.mostrarFormulario.set(true);
  }

  cancelarFormulario() {
    this.mostrarFormulario.set(false);
    this.ordenEditando.set(null);
  }

  async guardarOrden() {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    this.errorMsg.set(null);
    this.submitting.set(true);

    try {
      const f = this.formulario.value;
      const datos = {
        fecha: this.ordenEditando()?.fecha || new Date(),
        cliente: f.cliente,
        direccion: f.direccion,
        telefono: f.telefono || '',
        descripcion: f.descripcion,
        items: f.items,
        materiales: f.materiales,
        total: this.total()
      };

      let guardada: OrdenTrabajo | undefined;
      const editando = this.ordenEditando();
      if (editando) {
        await this.servicio.editarOrden(editando.id, datos);
        guardada = await this.servicio.buscarPorId(editando.id);
      } else {
        guardada = await this.servicio.agregarOrden(datos);
      }

      this.ordenGuardada.set(guardada || null);
      this.showModal.set(true);
      this.mostrarFormulario.set(false);
      this.ordenEditando.set(null);
      await this.actualizarOrdenes();
    } catch (error: any) {
      this.errorMsg.set('Error al guardar: ' + (error?.message || 'Verifica la conexion'));
    } finally {
      this.submitting.set(false);
    }
  }

  async cambiarEstado(orden: OrdenTrabajo, event: Event) {
    const estado = (event.target as HTMLSelectElement).value as EstadoOrden;
    await this.servicio.cambiarEstado(orden.id, estado);
    await this.actualizarOrdenes();
  }

  confirmarEliminacion(orden: OrdenTrabajo) {
    this.ordenAEliminar.set(orden);
    this.showModalEliminar.set(true);
  }

  async ejecutarEliminacion() {
    const orden = this.ordenAEliminar();
    if (!orden) return;

    this.submittingEliminacion.set(true);
    try {
      await this.servicio.eliminarOrden(orden.id);
      this.showModalEliminar.set(false);
      this.ordenAEliminar.set(null);
      await this.actualizarOrdenes();
    } catch (error: any) {
      this.errorMsg.set('Error al eliminar: ' + (error?.message || ''));
    } finally {
      this.submittingEliminacion.set(false);
    }
  }

  cancelarEliminacion() {
    this.showModalEliminar.set(false);
    this.ordenAEliminar.set(null);
  }

  cerrarModal() {
    this.showModal.set(false);
    this.ordenGuardada.set(null);
  }

  cerrarError() {
    this.errorMsg.set(null);
  }

  async descargarPDF(orden: OrdenTrabajo) {
    await this.pdf.descargarOrden(orden);
  }

  claseEstado(estado: EstadoOrden): string {
    switch (estado) {
      case 'Pendiente': return 'bg-warning';
      case 'En curso': return 'bg-info';
      case 'Finalizada': return 'bg-success';
      case 'Cobrada': return 'bg-secondary';
    }
  }

  formatDate(date: Date): string {
    return this.pdf.formatDate(date);
  }

  formatCurrency(value: number): string {
    return this.pdf.formatCurrency(value);
  }
}
