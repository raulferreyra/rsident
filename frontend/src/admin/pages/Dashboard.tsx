import { useEffect, useState } from 'react';
import { api } from '../../api/client';

import './Dashboard.css';

interface DashboardResponse {
    message: string;
    uid: string;
    products: number;
    orders: number;
    customers: number;
}

export default function Dashboard() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [stats, setStats] = useState<DashboardResponse | null>(null);

    useEffect(() => {
        let active = true;

        const loadDashboard = async () => {
            try {
                const response = await api.get<DashboardResponse>(
                    '/admin/dashboard',
                );

                if (active) {
                    setStats(response);
                }
            } catch (err) {
                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : 'Error conectando con el backend',
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        void loadDashboard();

        return () => {
            active = false;
        };
    }, []);

    return (
        <main className="admin-dashboard">
            {loading && <p>Conectando con el backend...</p>}

            {!loading && error && <p role="alert">{error}</p>}

            {!loading && !error && stats && (
                <>
                    <p>{stats.message}</p>

                    <section className="admin-dashboard__content">
                        <article>
                            <span>Productos</span>
                            <strong>{stats.products}</strong>
                        </article>

                        <article>
                            <span>Pedidos</span>
                            <strong>{stats.orders}</strong>
                        </article>

                        <article>
                            <span>Clientes con pedidos</span>
                            <strong>{stats.customers}</strong>
                        </article>

                        <article>
                            <span>Instagram</span>
                            <strong>No conectado</strong>
                        </article>
                    </section>
                </>
            )}
        </main>
    );
}
