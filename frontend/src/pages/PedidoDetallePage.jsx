import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ordersApi } from "../services/sprint3";
import { ESTADOS_PEDIDO, claseEstado, codigoPedido, estadoPedido, fecha, money } from "./pedidosFormato";
import "./PedidoDetallePage.css";

function PedidoDetallePage() {
  const { id } = useParams(), navigate = useNavigate();
  const [pedido, setPedido] = useState(null), [error, setError] = useState(null), [version, setVersion] = useState(0);
  const [guardando, setGuardando] = useState(false), [aviso, setAviso] = useState(null);

  async function cambiarEstado(status) {
    setGuardando(true); setAviso(null);
    try { const actualizado = await ordersApi.updateStatus(pedido.id, status); setPedido(actualizado); setAviso({ ok: true, texto: `Pedido marcado como «${estadoPedido(status)}».` }); }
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
        <span className={claseEstado(pedido.status)}>{estado}</span>
      </div>
      <div className="pedido-estado-acciones" role="group" aria-label="Cambiar estado del pedido">
        {pedido.status === "Delivered"
          ? <span className="muted">Pedido entregado: ya no cambia de estado.</span>
          : Object.keys(ESTADOS_PEDIDO).filter(s => s !== pedido.status).map(s =>
            <button key={s} type="button" className={s === "Delivered" ? "" : "secondary"} disabled={guardando} onClick={() => cambiarEstado(s)}>Marcar como {ESTADOS_PEDIDO[s].toLowerCase()}</button>)}
      </div>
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
