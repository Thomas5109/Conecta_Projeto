import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Linking, Pressable, Text, TextInput, View } from 'react-native';
import MainScreenLayout from '../components/MainScreenLayout';
import { lerUsuario } from '../services/storage/localData';
import { localDataStyles as styles } from '../theme/localDataStyles';
import { colors } from '../theme/colors';
import {
  formatarDdd,
  formatarNumeroTelefone,
  formatarTelefoneCompleto,
} from '../utils/phone';
import EmergencyContact, {
  OPCOES_CANAL,
  OPCOES_PARENTESCO,
  type CanalComunicacao,
  type ParentescoContato,
} from '../database/models/EmergencyContactModel';
import {
  listarContatosEmergencia,
  removerContatoEmergencia,
  salvarContatoEmergencia,
} from '../database/helpers/emergencyContactRepository';

function rotuloParentesco(valor: ParentescoContato): string {
  return OPCOES_PARENTESCO.find((item) => item.valor === valor)?.rotulo ?? 'Outro';
}

function rotuloCanal(valor: CanalComunicacao): string {
  return OPCOES_CANAL.find((item) => item.valor === valor)?.rotulo ?? valor;
}

export default function ContatosScreen() {
  const [clienteId, setClienteId] = useState('local');
  const [nome, setNome] = useState('');
  const [ddd, setDdd] = useState('');
  const [numeroTelefone, setNumeroTelefone] = useState('');
  const [parentesco, setParentesco] = useState<ParentescoContato>('FILHO_A');
  const [canalPreferencial, setCanalPreferencial] = useState<CanalComunicacao>('SMS');
  const [contatos, setContatos] = useState<EmergencyContact[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');

  const carregarContatos = useCallback(async (idAtual: string) => {
    const lista = await listarContatosEmergencia(idAtual);
    setContatos(lista);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;

      void lerUsuario()
        .then(async (usuario) => {
          if (!ativo) return;
          const idResolvido = usuario?.idCliente != null ? String(usuario.idCliente) : 'local';
          setClienteId(idResolvido);
          await carregarContatos(idResolvido);
        })
        .catch(() => {
          if (ativo) setErro('Não foi possível carregar os contatos de emergência.');
        });

      return () => {
        ativo = false;
      };
    }, [carregarContatos]),
  );

  async function adicionar() {
    if (carregando) return;
    setErro('');
    setMensagem('');

    const dddLimpo = ddd.replace(/\D/g, '');
    const numeroLimpo = numeroTelefone.replace(/\D/g, '');

    if (!nome.trim() || dddLimpo.length !== 2 || ![8, 9].includes(numeroLimpo.length)) {
      setErro('Informe o nome, o DDD com 2 números e um telefone válido.');
      return;
    }

    setCarregando(true);
    try {
      await salvarContatoEmergencia({
        clienteId,
        nome,
        telefone: formatarTelefoneCompleto(ddd, numeroTelefone),
        parentesco,
        canalPreferencial,
      });

      await carregarContatos(clienteId);
      setNome('');
      setDdd('');
      setNumeroTelefone('');
      setParentesco('FILHO_A');
      setCanalPreferencial('SMS');
      setMensagem('Contato de emergência salvo no banco local.');
    } catch {
      setErro('Não foi possível salvar o contato de emergência.');
    } finally {
      setCarregando(false);
    }
  }

  function confirmarRemocao(contato: EmergencyContact) {
    Alert.alert(
      'Remover contato',
      `Deseja remover ${contato.nome} da sua lista de emergência?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: () => {
            void removerContatoEmergencia(contato.id)
              .then(() => carregarContatos(clienteId))
              .catch(() => Alert.alert('Erro', 'Não foi possível remover o contato.'));
          },
        },
      ],
    );
  }

  async function ligar(numero: string) {
    try {
      await Linking.openURL(`tel:${numero.replace(/\D/g, '')}`);
    } catch {
      Alert.alert('Erro', 'Não foi possível abrir o aplicativo de telefone.');
    }
  }

  return (
    <MainScreenLayout>
      <Text style={styles.titulo}>Contatos de emergência</Text>
      <Text style={styles.subtitulo}>
        Pessoas que serão avisadas automaticamente em caso de medição crítica.
      </Text>

      <Text style={styles.rotulo}>
        Nome do contato <Text style={styles.obrigatorioBadge}>  OBRIGATÓRIO  </Text>
      </Text>
      <TextInput
        style={[styles.entrada, styles.inputObrigatorio]}
        value={nome}
        onChangeText={setNome}
        placeholder="Ex.: Maria Silva"
        placeholderTextColor={colors.placeholder}
        editable={!carregando}
      />

      <Text style={styles.rotulo}>
        Telefone <Text style={styles.obrigatorioBadge}>  OBRIGATÓRIO  </Text>
      </Text>
      <View style={styles.telefoneLinha}>
        <View style={styles.telefoneDdd}>
          <Text style={styles.telefoneSubLabel}>DDD</Text>
          <TextInput
            style={[styles.entrada, styles.inputObrigatorio, styles.telefoneInput]}
            value={ddd}
            onChangeText={(valor) => setDdd(formatarDdd(valor))}
            placeholder="65"
            placeholderTextColor={colors.placeholder}
            keyboardType="number-pad"
            maxLength={2}
            editable={!carregando}
            accessibilityLabel="DDD do telefone de emergência"
          />
        </View>
        <View style={styles.telefoneNumero}>
          <Text style={styles.telefoneSubLabel}>Número do telefone</Text>
          <TextInput
            style={[styles.entrada, styles.inputObrigatorio, styles.telefoneInput]}
            value={numeroTelefone}
            onChangeText={(valor) => setNumeroTelefone(formatarNumeroTelefone(valor))}
            placeholder="9 1234-5678"
            placeholderTextColor={colors.placeholder}
            keyboardType="phone-pad"
            maxLength={12}
            editable={!carregando}
            accessibilityLabel="Número do telefone sem DDD"
          />
        </View>
      </View>

      <Text style={[styles.rotulo, { marginTop: 20 }]}>Vínculo / Parentesco</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {OPCOES_PARENTESCO.map((opcao) => {
          const selecionado = parentesco === opcao.valor;
          return (
            <Pressable
              key={opcao.valor}
              style={[
                styles.chip,
                { flexBasis: '47%', flexGrow: 1, minHeight: 48 },
                selecionado && styles.chipSelecionado,
              ]}
              onPress={() => {
                setParentesco(opcao.valor);
                setErro('');
              }}
              disabled={carregando}
              accessibilityRole="button"
              accessibilityState={{ selected: selecionado }}
            >
              <Text style={[styles.textoChip, selecionado && styles.textoChipSelecionado]}>
                {opcao.rotulo}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.rotulo, { marginTop: 20 }]}>Canal de alerta</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {OPCOES_CANAL.map((opcao) => {
          const selecionado = canalPreferencial === opcao.valor;
          return (
            <Pressable
              key={opcao.valor}
              style={[
                styles.chip,
                { flexBasis: '30%', flexGrow: 1, minHeight: 48 },
                selecionado && styles.chipSelecionado,
              ]}
              onPress={() => {
                setCanalPreferencial(opcao.valor);
                setErro('');
              }}
              disabled={carregando}
              accessibilityRole="button"
              accessibilityState={{ selected: selecionado }}
            >
              <Text style={[styles.textoChip, selecionado && styles.textoChipSelecionado]}>
                {opcao.rotulo}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {erro !== '' && (
        <Text style={styles.erro} accessibilityRole="alert">
          {erro}
        </Text>
      )}
      {mensagem !== '' && (
        <Text style={styles.texto} accessibilityLiveRegion="polite">
          {mensagem}
        </Text>
      )}

      <Pressable
        style={[styles.botao, carregando && { opacity: 0.7 }]}
        onPress={() => void adicionar()}
        disabled={carregando}
        accessibilityRole="button"
      >
        <Text style={styles.textoBotao}>
          {carregando ? 'Salvando…' : 'Adicionar contato'}
        </Text>
      </Pressable>

      <Text style={styles.tituloSecao}>Lista de contatos</Text>
      {contatos.length === 0 ? (
        <Text style={styles.textoVazio}>Nenhum contato cadastrado.</Text>
      ) : (
        contatos.map((contato) => (
          <View key={contato.id} style={styles.cartao}>
            <Text style={styles.tituloCartao}>{contato.nome}</Text>
            <Text style={styles.texto}>
              {rotuloParentesco(contato.parentesco)} · {contato.telefone}
            </Text>
            <Text style={styles.texto}>
              Alerta via: {rotuloCanal(contato.canalPreferencial)}
            </Text>
            <View style={styles.linha}>
              <Pressable
                style={[styles.botaoAcao, { flex: 1 }]}
                onPress={() => void ligar(contato.telefone)}
                accessibilityRole="button"
              >
                <Text style={styles.textoBotaoAcao}>Ligar</Text>
              </Pressable>
              <Pressable
                style={[styles.botaoAcao, styles.botaoAcaoPerigo, { flex: 1 }]}
                onPress={() => confirmarRemocao(contato)}
                accessibilityRole="button"
              >
                <Text style={[styles.textoBotaoAcao, styles.textoBotaoAcaoPerigo]}>Remover</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </MainScreenLayout>
  );
}