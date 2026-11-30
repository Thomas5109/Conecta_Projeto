// Na versão web, a persistência de token JWT e o sync com WatermelonDB são ignorados

export async function lerToken(): Promise<string | null> {
    return null;
}

export async function salvarToken(_token: string): Promise<void> {
    // Ignorado na versão web
}

export async function removerToken(): Promise<void> {
    // Ignorado na versão web
}