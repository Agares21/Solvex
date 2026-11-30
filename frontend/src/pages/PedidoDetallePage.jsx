import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ordersApi } from "../services/sprint3";
import { claseEstado, codigoPedido, estadoPedido, fecha, money } from "./pedidosFormato";

/** Acciones que ofrece cada estado. Entregar y cancelar piden confirmación porque no se pueden deshacer. */
const ACCIONES = {
  Pending: [{ status: "InProgress", texto: "▶ Empezar a preparar" }, { status: "Delivered", texto: "📦 Entregar", confirmar: true }, { status: "Cancelled", texto: "Cancelar pedido", confirmar: true, peligro: true }],
  InProgress: [{ status: "Delivered", texto: "📦 Entregar", confirmar: true }, { status: "Pending", texto: "↩ Volver a pendiente" }, { status: "Cancelled", texto: "Cancelar pedido", confirmar: true, peligro: true }],
};
import "./PedidoDetallePage.css";

function PedidoDetallePage() {
  const { id } = useParams(), navigate = useNavigate();
  const [pedido, setPedido] = useState(null), [error, setError] = useState(null), [version, setVersion] = useState(0);
  const [guardando, setGuardando] = useState(false), [aviso, setAviso] = useState(null), [confirmando, setConfirmando] = useState(null);

  async function cambiarEstado(status) {
    setGuardando(true); setAviso(null);
    try {
      const actualizado = await ordersApi.updateStatus(pedido.id, status);
      setPedido(actualizado); setConfirmando(null);
      setAviso({ ok: true, texto: status === "Delivered" ? "Pedido entregado. Las unidades se descontaron del inventario." : `Pedido marcado como «${estadoPedido(status)}».` });
    }
    catch (e) { setAviso({ ok: false, texto: e.message }); }
    finally { setGuardando(false); }
  }

  useEffect(() => {
    const controller = new AbortController(); setPedido(null); setError(null);
    ordersApi.get(id, controller.signal).then(setPedido).catch(e => { if (!controller.signal.aborted) setError(e); });
    return () => controller.abort();
  }, [id, version]);

  const origen = useLocation().state;
  const volver = <button onClick={() => navigate(origen?.volverA ?? "/orders")} className="pedido-detalle-btn-volver">← {origen?.volverTexto ?? "Volver a pedidos"}</button>;

  if (error?.status === 404) return <div className="pedido-detalle-page"><div className="pedido-detalle-no-encontrado">
    <h2>Pedido no encontrado</h2><p>No existe un pedido con el código {codigoPedido(id)}.</p>{volver}
  </div></div>;

  if (error) return <div className="pedido-detalle-page"><div className="pedido-detalle-no-encontrado">
    <h2>No se pudo cargar el pedido</h2><p role="alert">{error.message}</p>
    <div className="pedido-detalle-acciones"><button className="pedido-detalle-btn-volver" onClick={() => setVersion(v => v + 1)}>Reintentar</button>{volver}</div>
  </div></div>;

  if (!pedido) return <div className="pedido-detalle-page"><p className="notice" role="status">Cargando pedido…</p></div>;

  const estado = estadoPedido(pedido.status);
  return <div className="pedido-detalle-page">
    <div className="pedido-detalle-header">
      {volver}
      <div className="pedido-detalle-title">
        <div><h1>Detalle del pedido</h1><p>Información completa del pedido registrado.</p></div>
        <span key={pedido.status} className={`${claseEstado(pedido.status)} pedido-estado-cambio`}>{estado}</span>
      </div>
      <div className="pedido-estado-acciones" role="group" aria-label="Cambiar estado del pedido">
        {!ACCIONES[pedido.status]
          ? <span className="pedido-estado-final">{pedido.status === "Delivered" ? "✔ Pedido entregado: ya no cambia de estado." : "✖ Pedido cancelado: ya no cambia de estado."}</span>
          : ACCIONES[pedido.status].map(a =>
            <button key={a.status} type="button" className={a.status === "Delivered" ? "" : `secondary${a.peligro ? " danger" : ""}`} disabled={guardando}
              onClick={() => a.confirmar ? setConfirmando(a.status) : cambiarEstado(a.status)}>{a.texto}</button>)}
      </div>
      {confirmando && <div className="pedido-confirmar" role="group" aria-label={confirmando === "Delivered" ? "Confirmar entrega" : "Confirmar cancelación"}>
        {confirmando === "Delivered"
          ? <><strong>¿Entregar {codigoPedido(pedido.id)}?</strong><p>Se descontarán del inventario:</p>
            <ul>{pedido.details.map(d => <li key={d.id}>{d.quantity} × {d.productName}</li>)}</ul></>
          : <><strong>¿Cancelar {codigoPedido(pedido.id)}?</strong><p>El pedido quedará cancelado y no se podrá reactivar. El inventario no cambia.</p></>}
        <div className="pedido-confirmar-botones">
          <button type="button" className={confirmando === "Cancelled" ? "pedido-btn-peligro" : ""} disabled={guardando} onClick={() => cambiarEstado(confirmando)}>
            {guardando ? "Guardando…" : confirmando === "Delivered" ? "Sí, entregar" : "Sí, cancelar pedido"}</button>
          <button type="button" className="secondary" disabled={guardando} onClick={() => setConfirmando(null)}>Volver</button>
        </div>
      </div>}
      {aviso && <p className={`notice ${aviso.ok ? "success" : "error"}`} role={aviso.ok ? "status" : "alert"}>{aviso.texto}</p>}
    </div>
    <div className="pedido-detalle-grid">
      <section className="pedido-detalle-card"><h2>Información general</h2>
        <div className="pedido-detalle-info">
          <div><span>Código del pedido</span><strong>{codigoPedido(pedido.id)}</strong></div>
          <div><span>Cliente</span><strong><Link to={`/customers/${pedido.customerId}`} title="Ver historial del cliente">{pedido.customerName}</Link></strong></div>
          <div><span>Fecha de registro</span><strong>{fecha(pedido.registeredAt)}</strong></div>
          <div><span>Estado actual</span><strong>{estado}</strong></div>
          <div><span>Origen</span><strong>{pedido.isOnline ? "Tienda en línea" : "Mostrador"}</strong></div>
        </div>
      </section>
      <section className="pedido-detalle-card"><h2>Productos del pedido</h2>
        <div className="pedido-detalle-table-container">
          <table className="pedido-detalle-table">
            <thead><tr><th>Producto</th><th>Cantidad</th><th>Precio unitario</th><th>Subtotal</th></tr></thead>
            <tbody>{pedido.details.map(linea => <tr key={linea.id}>
              <td>{linea.productName}<br /><small>{linea.productCode}</small></td>
              <td>{linea.quantity}</td><td>{money(linea.unitPrice)}</td><td>{money(linea.subtotal)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="pedido-detalle-total"><span>Total del pedido</span><strong>{money(pedido.total)}</strong></div>
      </section>
      <section className="pedido-detalle-card"><h2>Observaciones</h2>
        <div className="pedido-detalle-observaciones">{pedido.observations || "No se registraron observaciones para este pedido."}</div>
      </section>
    </div>
  </div>;
}

export default PedidoDetallePage;
