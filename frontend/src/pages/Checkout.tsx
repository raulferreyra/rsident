import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { useCart } from '../cart';
import { publicUpload } from '../api/client';
import { formatPrice, getImageURL } from '../utils';
import './Checkout.css';

const shippingOptions = [
    {
        value: 'lima_metropolitana',
        label: 'Lima Metropolitana',
        price: 12,
    },
    {
        value: 'lima_provincias',
        label: 'Lima Provincias',
        price: 15,
    },
    {
        value: 'otras_provincias',
        label: 'Otras provincias',
        price: 12,
    },
] as const;

interface OrderResponse {
    orderNumber: string;
    total: number;
    initPoint?: string;
}

interface UbigeoDepartment {
    id: number;
    departamento: string;
    ubigeo: string;
}

interface UbigeoProvince {
    id: number;
    provincia: string;
    ubigeo: string;
    departamento_id: number;
}

interface UbigeoDistrict {
    id: number;
    distrito: string;
    ubigeo: string;
    provincia_id: number;
    departamento_id: number;
}

const UBIGEO_BASE_URL = 'https://raw.githubusercontent.com/RitchieRD/ubigeos-peru-data/main/json';

export default function Checkout() {
    const navigate = useNavigate();
    const {
        items,
        subtotal,
        clearCart,
    } = useCart();

    const [shippingZone, setShippingZone] = useState(
        'lima_metropolitana',
    );
    const [email, setEmail] = useState('');
    const [departments, setDepartments] = useState<UbigeoDepartment[]>([]);
    const [provinces, setProvinces] = useState<UbigeoProvince[]>([]);
    const [districts, setDistricts] = useState<UbigeoDistrict[]>([]);
    const [departmentId, setDepartmentId] = useState('');
    const [provinceId, setProvinceId] = useState('');
    const [districtId, setDistrictId] = useState('');
    const [ubigeoLoading, setUbigeoLoading] = useState(true);
    const [ubigeoError, setUbigeoError] = useState('');

    const department = departments.find((item) => String(item.id) === departmentId)?.departamento ?? '';
    const province = provinces.find((item) => String(item.id) === provinceId)?.provincia ?? '';
    const district = districts.find((item) => String(item.id) === districtId)?.distrito ?? '';

    useEffect(() => {
        const controller = new AbortController();

        async function loadUbigeo() {
            setUbigeoLoading(true);
            setUbigeoError('');
            try {
                const [departmentResponse, provinceResponse, districtResponse] = await Promise.all([
                    fetch(`${UBIGEO_BASE_URL}/1_ubigeo_departamentos.json`, { signal: controller.signal }),
                    fetch(`${UBIGEO_BASE_URL}/2_ubigeo_provincias.json`, { signal: controller.signal }),
                    fetch(`${UBIGEO_BASE_URL}/3_ubigeo_distritos.json`, { signal: controller.signal }),
                ]);
                if (!departmentResponse.ok || !provinceResponse.ok || !districtResponse.ok) {
                    throw new Error('No se pudo cargar la base de datos UBIGEO.');
                }
                const [departmentResponseData, provinceResponseData, districtResponseData] = await Promise.all([
                    departmentResponse.json() as Promise<{ ubigeo_departamentos: UbigeoDepartment[] }>,
                    provinceResponse.json() as Promise<{ ubigeo_provincias: UbigeoProvince[] }>,
                    districtResponse.json() as Promise<{ ubigeo_distritos: UbigeoDistrict[] }>,
                ]);

                const departmentData = departmentResponseData.ubigeo_departamentos;
                const provinceData = provinceResponseData.ubigeo_provincias;
                const districtData = districtResponseData.ubigeo_distritos;

                if (!Array.isArray(departmentData) || !Array.isArray(provinceData) || !Array.isArray(districtData)) {
                    throw new Error('La estructura de los datos UBIGEO no es válida.');
                }

                setDepartments(departmentData);
                setProvinces(provinceData);
                setDistricts(districtData);

                const lima = departmentData.find(
                    (item) => item.departamento.toLocaleLowerCase('es-PE') === 'lima',
                );

                if (lima) setDepartmentId(String(lima.id));
            } catch (loadError) {
                if (loadError instanceof DOMException && loadError.name === 'AbortError') return;
                setUbigeoError('No se pudo cargar UBIGEO. Revisa la conexión e intenta recargar la página.');
            } finally {
                if (!controller.signal.aborted) setUbigeoLoading(false);
            }
        }

        void loadUbigeo();
        return () => controller.abort();
    }, []);

    const availableProvinces = useMemo(
        () => provinces.filter((item) => String(item.departamento_id) === departmentId),
        [provinces, departmentId],
    );
    const availableDistricts = useMemo(
        () => districts.filter((item) => String(item.provincia_id) === provinceId),
        [districts, provinceId],
    );
    const [address, setAddress] = useState('');
    const [addressReference, setAddressReference] = useState('');
    const [latitude, setLatitude] = useState<number | null>(null);
    const [longitude, setLongitude] = useState<number | null>(null);
    const paymentMethod = 'yape' as const;
    const [pickupName, setPickupName] = useState('');
    const [pickupDNI, setPickupDNI] = useState('');
    const [paymentProof, setPaymentProof] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const shipping = useMemo(
        () =>
            shippingOptions.find(
                (option) => option.value === shippingZone,
            ) ?? shippingOptions[0],
        [shippingZone],
    );

    const total = subtotal + shipping.price;

    if (items.length === 0) {
        return (
            <main className="checkout-page">
                <section className="checkout-page__empty">
                    <h1>No hay productos para comprar</h1>
                    <Link to="/tienda">Volver a la tienda</Link>
                </section>
            </main>
        );
    }

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError('');

        if (!department || !province || !district) {
            setError('Completa el departamento, provincia y distrito de envío.');
            return;
        }
        if (!paymentProof) {
            setError('Debes adjuntar la imagen del comprobante de Yape.');
            return;
        }
        if (paymentProof && (!['image/jpeg', 'image/png', 'image/webp'].includes(paymentProof.type) || paymentProof.size > 5 * 1024 * 1024)) {
            setError('El comprobante debe ser JPG, PNG o WEBP y no superar 5 MB.');
            return;
        }
        if (!/^\d{8}$/.test(pickupDNI)) {
            setError('El DNI debe tener 8 dígitos.');
            return;
        }

        setSubmitting(true);
        const order = {
            customerEmail: email,
            address,
            addressReference,
            department,
            province,
            district,
            latitude,
            longitude,
            shippingZone,
            paymentMethod,
            pickupName,
            pickupDni: pickupDNI,
            items: items.map((item) => ({
                productId: item.productId,
                variantId: item.variantId,
                quantity: item.quantity,
            })),
        };

        try {
            const result = await publicUpload<OrderResponse>(
                '/orders',
                { order: JSON.stringify(order) },
                paymentProof as File,
            );
            clearCart();
            navigate(`/compra-confirmada/${result.orderNumber}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo registrar la compra.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="checkout-page">
            <div className="checkout-page__header">
                <Link to="/carrito">← Carrito</Link>
                <h1>Finalizar compra</h1>
            </div>

            <div className="checkout-page__layout">
                <form className="checkout-form" onSubmit={handleSubmit}>
                    <section className="checkout-section">
                        <h2>Datos de contacto</h2>
                        <label>
                            Correo electrónico
                            <input
                                type="email"
                                value={email}
                                onChange={(event) =>
                                    setEmail(event.target.value)
                                }
                                required
                            />
                            <small>
                                Te enviaremos aquí la confirmación y la
                                información de la tienda Shalom donde podrás
                                recoger tu pedido.
                            </small>
                        </label>
                    </section>

                    <section className="checkout-section">
                        <h2>Envío</h2>
                        <label>
                            Destino del envío
                            <select
                                value={shippingZone}
                                onChange={(event) =>
                                    setShippingZone(event.target.value)
                                }
                            >
                                {shippingOptions.map((option) => (
                                    <option
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label} — {formatPrice(option.price)}
                                    </option>
                                ))}
                            </select>
                        </label>

                        {ubigeoError && <p className="checkout-section__notice" role="alert">{ubigeoError}</p>}
                        <label>
                            Departamento
                            <select
                                value={departmentId}
                                onChange={(event) => {
                                    setDepartmentId(event.target.value);
                                    setProvinceId('');
                                    setDistrictId('');
                                }}
                                required
                                disabled={ubigeoLoading || departments.length === 0}
                            >
                                <option value="">{ubigeoLoading ? 'Cargando departamentos…' : 'Selecciona un departamento'}</option>
                                {departments.map((item) => <option key={item.id} value={String(item.id)}>{item.departamento}</option>)}
                            </select>
                        </label>
                        <label>
                            Provincia
                            <select
                                value={provinceId}
                                onChange={(event) => {
                                    setProvinceId(event.target.value);
                                    setDistrictId('');
                                }}
                                required
                                disabled={ubigeoLoading || !departmentId}
                                autoComplete="address-level2"
                            >
                                <option value="">Selecciona una provincia</option>
                                {availableProvinces.map((item) => <option key={item.id} value={String(item.id)}>{item.provincia}</option>)}
                            </select>
                        </label>
                        <label>
                            Distrito
                            <select
                                value={districtId}
                                onChange={(event) => setDistrictId(event.target.value)}
                                required
                                disabled={ubigeoLoading || !provinceId}
                                autoComplete="address-level3"
                            >
                                <option value="">Selecciona un distrito</option>
                                {availableDistricts.map((item) => <option key={item.id} value={String(item.id)}>{item.distrito}</option>)}
                            </select>
                        </label>
                        <label>
                            Dirección exacta
                            <textarea value={address} onChange={(event) => setAddress(event.target.value)} rows={3} required autoComplete="street-address" />
                        </label>
                        <label>
                            Referencia (opcional)
                            <input type="text" value={addressReference} onChange={(event) => setAddressReference(event.target.value)} placeholder="Piso, color de puerta, referencia cercana" />
                        </label>
                        <button type="button" className="checkout-form__location" onClick={() => {
                            if (!navigator.geolocation) { setError('Este navegador no permite obtener la ubicación.'); return; }
                            navigator.geolocation.getCurrentPosition((position) => {
                                setLatitude(position.coords.latitude);
                                setLongitude(position.coords.longitude);
                                setError('');
                            }, () => setError('No se pudo obtener la ubicación. Puedes continuar sin coordenadas.'), { enableHighAccuracy: true, timeout: 10000 });
                        }}>Usar mi ubicación (opcional)</button>
                        {latitude !== null && longitude !== null && <small>Ubicación guardada: {latitude.toFixed(6)}, {longitude.toFixed(6)}</small>}

                        <div className="checkout-section__notice">
                            El envío se realizará mediante Shalom. La tienda
                            Shalom de destino será informada por correo cuando
                            tu pedido sea procesado.
                        </div>
                    </section>

                    <section className="checkout-section">
                        <h2>Persona que recogerá el pedido</h2>
                        <label>
                            Nombres completos
                            <input
                                type="text"
                                value={pickupName}
                                onChange={(event) =>
                                    setPickupName(event.target.value)
                                }
                                required
                            />
                        </label>

                        <label>
                            DNI
                            <input
                                type="text"
                                inputMode="numeric"
                                maxLength={8}
                                value={pickupDNI}
                                onChange={(event) =>
                                    setPickupDNI(
                                        event.target.value.replace(/\D/g, ''),
                                    )
                                }
                                required
                            />
                        </label>
                    </section>

                    <section className="checkout-section checkout-section--payment">
                        <h2>Pago</h2>
                        <label>
                            Método de pago
                            <select value={paymentMethod} disabled>
                                <option value="yape">Yape (validación manual)</option>
                            </select>
                        </label>

                        {paymentMethod === 'yape' && (
                            <>
                                <p>
                                    Escanea el QR de Yape y adjunta una imagen de la constancia.
                                    El pago será validado manualmente por RSIDENT.
                                </p>

                                <div className="checkout-payment__qr">
                                    <img
                                        src="/QR.png"
                                        alt="QR de pago RSIDENT"
                                        onError={(event) => {
                                            event.currentTarget.style.display = 'none';
                                            event.currentTarget.parentElement?.classList.add(
                                                'checkout-payment__qr--missing',
                                            );
                                        }}
                                    />
                                    <span>QR.png no configurado</span>
                                </div>

                                <label>
                                    Comprobante de pago
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={(event) =>
                                            setPaymentProof(
                                                event.target.files?.[0] ?? null,
                                            )
                                        }
                                        required
                                    />
                                    <small>
                                        Formatos permitidos: JPG, PNG o WEBP. Máximo 5 MB.
                                    </small>
                                </label>
                            </>
                        )}
                    </section>

                    {error && (
                        <div className="checkout-form__error">{error}</div>
                    )}

                    <button
                        type="submit"
                        className="checkout-form__submit"
                        disabled={submitting}
                    >
                        {submitting
                            ? 'Registrando compra...'
                            : 'Confirmar compra'}
                    </button>
                </form>

                <aside className="checkout-summary">
                    <h2>Tu compra</h2>

                    <div className="checkout-summary__items">
                        {items.map((item) => (
                            <div
                                key={item.key}
                                className="checkout-summary__item"
                            >
                                {item.imageUrl && (
                                    <img
                                        src={getImageURL(item.imageUrl)}
                                        alt={item.productName}
                                    />
                                )}
                                <div>
                                    <strong>{item.productName}</strong>
                                    <span>
                                        {item.colorName} {item.size && `· ${item.size}`}
                                    </span>
                                    <span>
                                        {item.quantity} × {formatPrice(item.price)}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="checkout-summary__line">
                        <span>Subtotal</span>
                        <strong>{formatPrice(subtotal)}</strong>
                    </div>

                    <div className="checkout-summary__line">
                        <span>Envío</span>
                        <strong>{formatPrice(shipping.price)}</strong>
                    </div>

                    <div className="checkout-summary__total">
                        <span>Total</span>
                        <strong>{formatPrice(total)}</strong>
                    </div>
                </aside>
            </div>
        </main>
    );
}
