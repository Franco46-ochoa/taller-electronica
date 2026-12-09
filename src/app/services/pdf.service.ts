import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Recibo } from '../models/recibo.model';
import { OrdenTrabajo, ItemOrden } from '../models/orden.model';

export type TipoDocRecibo = 'ingreso' | 'entrega' | 'presupuesto';

const MARGEN = 15;
const ANCHO = 210 - MARGEN * 2;
const ALTO_PAGINA = 297;
const LIMITE = 280;

const CONTACTO = [
  'Email: electronica.zenner@gmail.com',
  'Teléfono: 3886104298',
  'Responsable: Juan Carlos Ochoa'
];

interface Empresa {
  nombre: string;
  lineas: string[];
}

const CONTACTO_ELECTRO = [
  'Email: Joncharles1004@gmail.com',
  'Teléfono: 3886104298',
  'Responsable: Juan Carlos Ochoa'
];

const EMPRESA_ZENNERS: Empresa = { nombre: "Electrónica Zenner's", lineas: CONTACTO };
const EMPRESA_ELECTRO: Empresa = { nombre: 'Electro S.R.L', lineas: CONTACTO_ELECTRO };

@Injectable({
  providedIn: 'root'
})
export class PdfService {

  formatDate(date: Date | string): string {
    return new Date(date).toLocaleDateString('es-AR', {
      day: '2-digit', month: '2-digit', year: 'numeric'
    });
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency', currency: 'ARS'
    }).format(value);
  }

  async descargarRecibo(recibo: Recibo, tipo: TipoDocRecibo) {
    const p = new PdfDoc();
    p.encabezado(EMPRESA_ZENNERS);

    if (tipo === 'ingreso') {
      p.titulo('RECIBO DE RECEPCIÓN DE APARATO ELECTRÓNICO');
      p.cuadroId(recibo.id, this.formatDate(recibo.fecha));
      p.datosCliente([
        ['Nombre:', recibo.cliente.nombre],
        ['Dirección:', recibo.cliente.direccion],
        ['Teléfono:', recibo.cliente.telefono]
      ], 'Datos del Cliente');
      p.seccion('Detalles del Equipo');
      p.tabla(['Tipo de Aparato', 'Marca', 'Modelo', 'N° de Serie'],
        [[recibo.aparato.tipo, recibo.aparato.marca, recibo.aparato.modelo, recibo.aparato.numSerie]],
        [45, 45, 55, 35]);
      p.cajaTexto('Observaciones', recibo.observaciones);
      p.firmas(['Firma del Técnico', 'Firma del Cliente']);
      await p.guardar(`Recibo_${recibo.id}.pdf`);
    }

    if (tipo === 'entrega') {
      p.titulo('COMPROBANTE DE ENTREGA DE EQUIPO');
      p.cuadroId(recibo.id, this.formatDate(recibo.fechaEntrega || recibo.fecha));
      p.datosCliente([
        ['Nombre:', recibo.cliente.nombre],
        ['Dirección:', recibo.cliente.direccion],
        ['Teléfono:', recibo.cliente.telefono]
      ], 'Datos del Cliente');
      p.seccion('Equipo Entregado');
      p.tabla(['Tipo', 'Marca', 'Modelo', 'N° Serie'],
        [[recibo.aparato.tipo, recibo.aparato.marca, recibo.aparato.modelo, recibo.aparato.numSerie]],
        [45, 45, 55, 35]);
      p.datosCliente([
        ['Fecha de ingreso:', this.formatDate(recibo.fecha)],
        ['Fecha de entrega:', this.formatDate(recibo.fechaEntrega || recibo.fecha)],
        ['Costo de reparación:', this.formatCurrency(recibo.costoReparacion)],
        ['Observaciones finales:', recibo.observaciones || 'Sin observaciones']
      ], 'Detalles de la Entrega');
      p.nota('El trabajo realizado posee una garantía de 3 meses a partir de la fecha de entrega.');
      p.firmas(['Firma del Técnico', 'Firma del Cliente']);
      await p.guardar(`Entrega_${recibo.id}.pdf`);
    }

    if (tipo === 'presupuesto') {
      p.titulo('PRESUPUESTO DE REPARACIÓN');
      p.cuadroId(recibo.id, this.formatDate(recibo.fecha));
      p.datosCliente([
        ['Nombre:', recibo.cliente.nombre],
        ['Dirección:', recibo.cliente.direccion],
        ['Teléfono:', recibo.cliente.telefono]
      ], 'Datos del Cliente');
      p.seccion('Detalles del Equipo');
      p.tabla(['Tipo', 'Marca', 'Modelo', 'N° Serie'],
        [[recibo.aparato.tipo, recibo.aparato.marca, recibo.aparato.modelo, recibo.aparato.numSerie]],
        [45, 45, 55, 35]);
      p.cajaTexto('Diagnóstico', recibo.presupuesto?.diagnostico || 'Sin diagnóstico cargado');
      p.costoDestacado('Costo de la reparación:', this.formatCurrency(recibo.presupuesto?.costo || 0));
      p.nota('Este presupuesto tiene una validez de 15 días a partir de la fecha de emisión.');
      p.firmas(['Firma del Técnico']);
      await p.guardar(`Presupuesto_${recibo.id}.pdf`);
    }
  }

  async descargarOrden(orden: OrdenTrabajo) {
    const p = new PdfDoc();
    p.encabezado(EMPRESA_ELECTRO);
    p.titulo('ORDEN DE TRABAJO');
    p.cuadroId(orden.id, this.formatDate(orden.fecha));

    const clienteRows: [string, string][] = [
      ['Cliente / Obra:', orden.cliente],
      ['Dirección:', orden.direccion]
    ];
    if (orden.telefono) clienteRows.push(['Teléfono:', orden.telefono]);
    p.datosCliente(clienteRows, 'Datos del Cliente');

    if (orden.descripcion) {
      p.cajaTexto('Descripción del trabajo', orden.descripcion);
    }

    const aFilas = (items: ItemOrden[]) => items.map(i => [
      i.descripcion,
      String(i.cantidad),
      this.formatCurrency(i.precioUnitario),
      this.formatCurrency(i.cantidad * i.precioUnitario)
    ]);

    const subMO = orden.items.reduce((s, i) => s + i.cantidad * i.precioUnitario, 0);
    const subMat = orden.materiales.reduce((s, i) => s + i.cantidad * i.precioUnitario, 0);

    p.seccion('Mano de Obra');
    p.tabla(['Descripción', 'm²', 'P. Unitario/m²', 'Subtotal'],
      orden.items.length ? aFilas(orden.items) : [['Sin ítems', '-', '-', '-']],
      [95, 20, 32, 33]);
    p.subtotalLine('Subtotal mano de obra:', this.formatCurrency(subMO));

    p.seccion('Materiales');
    p.tabla(['Descripción', 'Cant.', 'P. Unitario', 'Subtotal'],
      orden.materiales.length ? aFilas(orden.materiales) : [['Sin materiales', '-', '-', '-']],
      [95, 20, 32, 33]);
    p.subtotalLine('Subtotal materiales:', this.formatCurrency(subMat));

    p.costoDestacado('TOTAL:', this.formatCurrency(orden.total));
    p.firmas(['Firma del Responsable', 'Firma del Cliente']);
    await p.guardar(`Orden_${orden.id}.pdf`);
  }
}

class PdfDoc {
  doc = new jsPDF('p', 'mm', 'a4');
  y = MARGEN;

  private nuevaPaginaSiNecesario(necesario: number) {
    if (this.y + necesario > LIMITE) {
      this.doc.addPage();
      this.y = MARGEN;
    }
  }

  encabezado(e: Empresa) {
    const d = this.doc;
    d.setFont('times', 'normal');
    d.setFontSize(9);
    e.lineas.forEach((linea, i) => {
      const [label, ...resto] = linea.split(': ');
      d.setFont('times', 'bold');
      d.text(`${label}:`, MARGEN, this.y + i * 5);
      d.setFont('times', 'normal');
      d.text(resto.join(': '), MARGEN + d.getTextWidth(`${label}: `), this.y + i * 5);
    });
    d.setFont('times', 'bold');
    d.setFontSize(14);
    d.text(e.nombre, 210 - MARGEN, this.y + 5, { align: 'right' });
    this.y += 18;
    d.setLineWidth(0.6);
    d.line(MARGEN, this.y, 210 - MARGEN, this.y);
    this.y += 8;
  }

  titulo(texto: string) {
    const d = this.doc;
    d.setFont('times', 'bold');
    d.setFontSize(13);
    d.text(texto, 105, this.y, { align: 'center' });
    this.y += 4;
    // Cuadro ID debajo, a la derecha
    this.y += 4;
  }

  cuadroId(id: string, fecha: string) {
    const d = this.doc;
    const texto = `${id} — ${fecha}`;
    d.setFont('times', 'bold');
    d.setFontSize(10);
    const w = d.getTextWidth(texto) + 8;
    const x = 210 - MARGEN - w;
    d.setDrawColor(0);
    d.setFillColor(245, 245, 245);
    d.rect(x, this.y - 4, w, 8, 'FD');
    d.text(texto, x + 4, this.y + 1.2);
    this.y += 10;
  }

  seccion(texto: string) {
    this.nuevaPaginaSiNecesario(12);
    const d = this.doc;
    d.setFont('times', 'bold');
    d.setFontSize(11);
    d.text(texto, MARGEN, this.y);
    this.y += 1.5;
    d.setLineWidth(0.2);
    d.setDrawColor(102, 102, 102);
    d.line(MARGEN, this.y, 210 - MARGEN, this.y);
    d.setDrawColor(0);
    this.y += 4;
  }

  datosCliente(filas: [string, string][], tituloSeccion: string) {
    this.seccion(tituloSeccion);
    const d = this.doc;
    const altoFila = 6.5;
    this.nuevaPaginaSiNecesario(filas.length * altoFila + 4);
    filas.forEach(([label, valor]) => {
      this.fila([label, valor], [45, ANCHO - 45], altoFila, true);
    });
    this.y += 4;
    void d;
  }

  tabla(headers: string[], filas: string[][], anchos: number[]) {
    const d = this.doc;
    const altoFila = 7;
    this.nuevaPaginaSiNecesario(altoFila * (filas.length + 1) + 4);
    // Header
    d.setFillColor(240, 240, 240);
    d.setFont('times', 'bold');
    d.setFontSize(9.5);
    this.fila(headers, anchos, altoFila, false, true);
    d.setFont('times', 'normal');
    filas.forEach(f => this.fila(f, anchos, altoFila, false));
    this.y += 4;
  }

  private fila(celdas: string[], anchos: number[], alto: number, negritaLabel = false, esHeader = false) {
    const d = this.doc;
    let x = MARGEN;
    celdas.forEach((celda, i) => {
      if (esHeader) {
        d.setFillColor(240, 240, 240);
        d.rect(x, this.y - 4.5, anchos[i], alto, 'FD');
      } else {
        d.rect(x, this.y - 4.5, anchos[i], alto);
      }
      if (negritaLabel && i === 0) {
        d.setFont('times', 'bold');
      } else {
        d.setFont('times', 'normal');
      }
      d.setFontSize(9);
      const texto = d.splitTextToSize(String(celda), anchos[i] - 4);
      d.text(texto, x + 2, this.y, { maxWidth: anchos[i] - 4 });
      x += anchos[i];
    });
    const altoReal = Math.max(alto, ...celdas.map((c, i) => d.splitTextToSize(String(c), anchos[i] - 4).length * 4 + 2));
    this.y += altoReal;
  }

  cajaTexto(tituloSeccion: string, texto: string) {
    this.seccion(tituloSeccion);
    const d = this.doc;
    d.setFont('times', 'normal');
    d.setFontSize(9.5);
    const lineas: string[] = d.splitTextToSize(texto || '-', ANCHO - 8);
    const alto = Math.max(14, lineas.length * 4.5 + 6);
    this.nuevaPaginaSiNecesario(alto + 4);
    d.setFillColor(249, 249, 249);
    d.rect(MARGEN, this.y, ANCHO, alto, 'FD');
    d.text(lineas, MARGEN + 4, this.y + 5);
    this.y += alto + 6;
  }

  costoDestacado(label: string, valor: string) {
    const d = this.doc;
    this.nuevaPaginaSiNecesario(12);
    d.setLineWidth(0.7);
    d.setFillColor(240, 240, 240);
    d.rect(MARGEN, this.y, ANCHO, 11, 'FD');
    d.setLineWidth(0.2);
    d.setFont('times', 'bold');
    d.setFontSize(11);
    d.text(label, MARGEN + 4, this.y + 7);
    d.setFontSize(13);
    d.text(valor, 210 - MARGEN - 4, this.y + 7, { align: 'right' });
    this.y += 15;
  }

  subtotalLine(label: string, valor: string) {
    const d = this.doc;
    d.setFont('times', 'normal');
    d.setFontSize(10);
    d.text(label, 210 - MARGEN - 60, this.y, { align: 'left' });
    d.setFont('times', 'bold');
    d.text(valor, 210 - MARGEN - 2, this.y, { align: 'right' });
    this.y += 6;
  }

  nota(texto: string) {
    const d = this.doc;
    this.nuevaPaginaSiNecesario(8);
    d.setFont('times', 'italic');
    d.setFontSize(8.5);
    d.text(texto, MARGEN, this.y);
    this.y += 8;
  }

  firmas(etiquetas: string[]) {
    const d = this.doc;
    const altoFirma = 20;
    // Las firmas quedan al pie de página si entran; si no, donde esté el cursor
    const yObjetivo = Math.max(this.y + 15, ALTO_PAGINA - MARGEN - altoFirma);
    if (yObjetivo > LIMITE + 10) { this.doc.addPage(); this.y = MARGEN; }
    const yFirma = Math.min(yObjetivo, ALTO_PAGINA - MARGEN - 8);
    const anchoLinea = etiquetas.length > 1 ? 70 : 80;
    const espacio = (ANCHO - anchoLinea * etiquetas.length) / (etiquetas.length + 1);
    etiquetas.forEach((et, i) => {
      const x = MARGEN + espacio + i * (anchoLinea + espacio);
      d.setLineWidth(0.4);
      d.line(x, yFirma, x + anchoLinea, yFirma);
      d.setFont('times', 'normal');
      d.setFontSize(8.5);
      d.text(et, x + anchoLinea / 2, yFirma + 4, { align: 'center' });
    });
  }

  async guardar(fileName: string) {
    if (Capacitor.isNativePlatform()) {
      const base64 = this.doc.output('datauristring').split(',')[1];
      const result = await Filesystem.writeFile({
        path: fileName,
        data: base64,
        directory: Directory.Documents
      });
      await Share.share({ title: fileName, url: result.uri });
    } else {
      this.doc.save(fileName);
    }
  }
}
