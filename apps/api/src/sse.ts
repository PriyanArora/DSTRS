type Client = (event: string, data: unknown) => void;

const clients = new Set<Client>();

export function addClient(fn: Client): () => void {
  clients.add(fn);
  return () => clients.delete(fn);
}

export function broadcast(event: string, data: unknown): void {
  for (const fn of clients) {
    try {
      fn(event, data);
    } catch {
      /* drop broken client */
    }
  }
}

export function clientCount(): number {
  return clients.size;
}
