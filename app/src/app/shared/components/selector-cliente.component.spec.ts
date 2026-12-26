import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SelectorClienteComponent } from './selector-cliente.component';

const clientes = ['Ana', 'María', 'Rosa'].map((nombre, i) => ({ id: i + 1, nombre, color: null, detalle: '' }));

function crear(seleccionado: number | null) {
  const f = TestBed.createComponent(SelectorClienteComponent);
  f.componentRef.setInput('clientes', clientes);
  f.componentRef.setInput('seleccionado', seleccionado);
  return f.componentInstance;
}

describe('selector de cliente', () => {
  it('busca sin tildes y mantiene el elegido primero', () => {
    const c = crear(3);
    c.busqueda.set('maria');
    expect(c.visibles().map((x) => x.nombre)).toEqual(['Rosa', 'María']);
  });

  it('Enter elige el primer resultado, no el que ya estaba', () => {
    const c = crear(3);
    let elegido = 0;
    c.elegir.subscribe((id) => (elegido = id));
    c.busqueda.set('an');
    c.tomarPrimero();
    expect(elegido).toBe(1);
    expect(c.busqueda()).toBe('');
  });
});
