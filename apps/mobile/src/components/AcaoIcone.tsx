import Svg, { Path } from 'react-native-svg';

export type TipoAcaoIcone = 'droplet' | 'heart' | 'phone';

interface AcaoIconeProps {
    tipo: TipoAcaoIcone;
    cor: string;
    tamanho?: number;
}

const caminhos: Record<TipoAcaoIcone, string[]> = {
    droplet: ['M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13Z'],
    heart: [
        'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
        'M3 12h4l2-4 4 8 2-4h6',
    ],
    phone: [
        'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.4 2.1L8.1 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.6 1.9Z',
    ],
};

export default function AcaoIcone({ tipo, cor, tamanho = 44 }: AcaoIconeProps) {
    return (
        <Svg
            width={tamanho}
            height={tamanho}
            viewBox="0 0 24 24"
            fill="none"
            stroke={cor}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            accessible={false}
        >
            {caminhos[tipo].map((caminho) => <Path key={caminho} d={caminho} />)}
        </Svg>
    );
}
