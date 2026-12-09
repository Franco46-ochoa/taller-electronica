import { Injectable } from '@angular/core';
import { initializeApp, getApp, getApps, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore, collection, addDoc, getDocs, getDoc, doc, updateDoc, deleteDoc, query, where, runTransaction, orderBy, limit } from 'firebase/firestore';
import { firebaseConfig } from '../../environments/firebase';
import { OrdenTrabajo, EstadoOrden } from '../models/orden.model';

@Injectable({
  providedIn: 'root'
})
export class OrdenService {
  private app: FirebaseApp;
  private db: Firestore;
  private ordenesCollectionName = 'ordenes';
  private counterDoc = 'contadores/ordenes';

  constructor() {
    this.app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    this.db = getFirestore(this.app);
  }

  private async generarId(): Promise<string> {
    const counterRef = doc(this.db, this.counterDoc);

    let base = 0;
    if (!(await getDoc(counterRef)).exists()) {
      const q = query(collection(this.db, this.ordenesCollectionName), orderBy('id', 'desc'), limit(1));
      const ultimas = await getDocs(q);
      if (!ultimas.empty) {
        const match = /(\d+)/.exec(ultimas.docs[0].data()['id'] || '');
        if (match) base = parseInt(match[1], 10);
      }
    }

    const num = await runTransaction(this.db, async (tx) => {
      const snap = await tx.get(counterRef);
      const siguiente = snap.exists() ? (snap.data()['ultimo'] || 0) + 1 : base + 1;
      tx.set(counterRef, { ultimo: siguiente });
      return siguiente;
    });
    return `OT-N°${num.toString().padStart(5, '0')}`;
  }

  async agregarOrden(orden: Omit<OrdenTrabajo, 'id' | 'estado'>): Promise<OrdenTrabajo> {
    const nueva: OrdenTrabajo = {
      ...orden,
      id: await this.generarId(),
      estado: 'Pendiente'
    };

    const firestoreOp = addDoc(collection(this.db, this.ordenesCollectionName), {
      ...nueva,
      fecha: nueva.fecha.toISOString()
    });

    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Firebase no respondio — revisa tu conexion o la configuracion de Firestore')), 15000)
    );

    await Promise.race([firestoreOp, timeout]);

    return nueva;
  }

  async getOrdenes(): Promise<OrdenTrabajo[]> {
    const querySnapshot = await getDocs(collection(this.db, this.ordenesCollectionName));
    return querySnapshot.docs.map(d => this.docToOrden(d));
  }

  async buscarPorId(id: string): Promise<OrdenTrabajo | undefined> {
    const q = query(collection(this.db, this.ordenesCollectionName), where('id', '==', id));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) { return undefined; }

    return this.docToOrden(querySnapshot.docs[0]);
  }

  async cambiarEstado(id: string, estado: EstadoOrden): Promise<boolean> {
    const docRef = await this.docRefPorId(id);
    if (!docRef) { return false; }

    const cambios: Record<string, any> = { estado };
    if (estado === 'Finalizada') {
      cambios['fechaFinalizada'] = new Date().toISOString();
    }

    await updateDoc(docRef, cambios);
    return true;
  }

  async editarOrden(id: string, cambios: Partial<OrdenTrabajo>): Promise<boolean> {
    const docRef = await this.docRefPorId(id);
    if (!docRef) { return false; }

    await updateDoc(docRef, { ...cambios });
    return true;
  }

  async eliminarOrden(id: string): Promise<boolean> {
    const docRef = await this.docRefPorId(id);
    if (!docRef) { return false; }

    await deleteDoc(docRef);
    return true;
  }

  private async docRefPorId(id: string) {
    const q = query(collection(this.db, this.ordenesCollectionName), where('id', '==', id));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) { return null; }

    return doc(this.db, this.ordenesCollectionName, querySnapshot.docs[0].id);
  }

  private docToOrden(docSnap: { data: () => any } | any): OrdenTrabajo {
    const data = docSnap.data ? docSnap.data() : docSnap;
    return {
      ...data,
      fecha: new Date(data.fecha),
      fechaFinalizada: data.fechaFinalizada ? new Date(data.fechaFinalizada) : undefined,
      items: data.items || [],
      materiales: data.materiales || []
    };
  }
}
