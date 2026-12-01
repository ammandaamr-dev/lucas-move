// Catálogo de exercícios do LUCAS MOVE.
// Cada exercício tem instruções, erros comuns e alternativa. `media` fica nulo até haver
// imagem ou vídeo com licença verificada; o app mostra o ícone do padrão de movimento e o texto.
// region: 'legs' (só pode aparecer no dia de pernas), 'upper', 'core'.

export const EQUIPMENT = {
  barra: 'Barra olímpica',
  anilhas: 'Anilhas',
  rack: 'Rack / gaiola',
  banco: 'Banco reto/inclinado',
  halteres: 'Halteres',
  polia: 'Polia / cross',
  maquinas: 'Máquinas (leg press, cadeiras)',
  barra_fixa: 'Barra fixa',
  kettlebell: 'Kettlebell',
  elasticos: 'Elásticos',
  esteira: 'Esteira',
};

// requires: lista de alternativas; cada item é uma lista de equipamentos exigidos juntos
const E = (slug, name, region, group, pattern, requires, compound, cues, errors, alt, extra = {}) => ({
  slug, name, region, group, pattern, requires, compound, cues, errors, alternative: alt, media: null, ...extra,
});

export const EXERCISES = [
  // ---------------- pernas (dia único)
  E('agachamento-livre', 'Agachamento livre com barra', 'legs', 'quadriceps', 'agachar', [['barra', 'anilhas', 'rack']], true,
    ['Barra apoiada no trapézio, pés na largura dos ombros', 'Desça controlando, joelhos seguindo a ponta dos pés', 'Tronco firme e coluna neutra; suba empurrando o chão'],
    ['Joelhos caindo para dentro', 'Calcanhar saindo do chão', 'Arredondar a lombar no fundo'], 'agachamento-goblet', { leg_muscles: ['quadriceps', 'gluteos'] }),
  E('agachamento-goblet', 'Agachamento goblet', 'legs', 'quadriceps', 'agachar', [['halteres'], ['kettlebell']], true,
    ['Segure o peso junto ao peito', 'Desça entre os quadris com o tronco alto', 'Cotovelos por dentro dos joelhos no fundo'],
    ['Inclinar demais o tronco', 'Perder a tensão no fundo'], 'leg-press', { leg_muscles: ['quadriceps', 'gluteos'] }),
  E('leg-press', 'Leg press 45°', 'legs', 'quadriceps', 'agachar', [['maquinas']], true,
    ['Pés no meio da plataforma', 'Desça até onde a lombar continua apoiada', 'Não trave os joelhos no topo'],
    ['Tirar o quadril do banco', 'Amplitude curta demais com carga alta'], 'agachamento-goblet', { leg_muscles: ['quadriceps', 'gluteos'] }),
  E('afundo-bulgaro', 'Agachamento búlgaro', 'legs', 'quadriceps', 'unilateral', [['halteres', 'banco'], ['banco']], true,
    ['Pé de trás apoiado no banco', 'Desça vertical, joelho da frente estável', 'Empurre pelo calcanhar da frente'],
    ['Passada curta demais', 'Joelho da frente colapsando para dentro'], 'passada', { leg_muscles: ['quadriceps', 'gluteos'] }),
  E('passada', 'Passada / afundo', 'legs', 'quadriceps', 'unilateral', [[]], true,
    ['Passo largo, desça os dois joelhos a 90°', 'Tronco alto', 'Volte empurrando a perna da frente'],
    ['Joelho de trás batendo no chão', 'Perder o equilíbrio por passo estreito'], 'afundo-bulgaro', { leg_muscles: ['quadriceps', 'gluteos'] }),
  E('cadeira-extensora', 'Cadeira extensora', 'legs', 'quadriceps', 'isolador', [['maquinas']], false,
    ['Eixo da máquina alinhado ao joelho', 'Suba controlado e segure 1 s no topo'],
    ['Usar impulso', 'Carga que impede a extensão completa'], 'passada', { leg_muscles: ['quadriceps'] }),
  E('levantamento-terra', 'Levantamento terra', 'legs', 'posteriores', 'dobradica', [['barra', 'anilhas']], true,
    ['Barra sobre o meio do pé, canelas próximas', 'Costas neutras, peito aberto, puxe a folga da barra', 'Empurre o chão e estenda quadril e joelhos juntos'],
    ['Arredondar a lombar', 'Barra longe do corpo', 'Hiperestender a lombar no topo'], 'terra-romeno', { leg_muscles: ['posteriores', 'gluteos'] }),
  E('terra-romeno', 'Levantamento terra romeno', 'legs', 'posteriores', 'dobradica', [['barra', 'anilhas'], ['halteres'], ['kettlebell']], true,
    ['Joelhos levemente flexionados e fixos', 'Leve o quadril para trás com a carga rente às pernas', 'Pare quando sentir os posteriores alongados, mantendo a coluna neutra'],
    ['Transformar em agachamento', 'Arredondar as costas para descer mais'], 'mesa-flexora', { leg_muscles: ['posteriores', 'gluteos'] }),
  E('stiff-unilateral', 'Stiff unilateral (peso do corpo ou halter)', 'legs', 'posteriores', 'dobradica', [[]], false,
    ['Apoie em uma perna, joelho levemente flexionado', 'Leve o quadril para trás e o tronco à frente com a coluna neutra', 'Volte contraindo glúteo e posteriores'],
    ['Girar o quadril', 'Arredondar as costas'], 'terra-romeno', { leg_muscles: ['posteriores', 'gluteos'] }),
  E('mesa-flexora', 'Mesa / cadeira flexora', 'legs', 'posteriores', 'isolador', [['maquinas']], false,
    ['Joelho alinhado ao eixo', 'Flexione controlando e volte devagar'],
    ['Tirar o quadril do banco', 'Volta sem controle'], 'flexora-elastico', { leg_muscles: ['posteriores'] }),
  E('flexora-elastico', 'Flexão de joelhos com elástico', 'legs', 'posteriores', 'isolador', [['elasticos']], false,
    ['Elástico preso baixo, deitado de bruços', 'Flexione e volte em 2–3 s'],
    ['Arquear a lombar'], 'terra-romeno', { leg_muscles: ['posteriores'] }),
  E('hip-thrust', 'Elevação de quadril (hip thrust)', 'legs', 'gluteos', 'quadril', [['barra', 'anilhas', 'banco'], ['halteres', 'banco'], ['banco']], true,
    ['Escápulas no banco, pés firmes', 'Suba contraindo glúteos, queixo levemente para baixo', 'Pausa de 1 s no topo'],
    ['Hiperestender a lombar', 'Pés longe demais'], 'ponte-gluteo', { leg_muscles: ['gluteos'] }),
  E('ponte-gluteo', 'Ponte de glúteo', 'legs', 'gluteos', 'quadril', [[]], false,
    ['Deitado, pés próximos ao quadril', 'Suba o quadril e contraia por 1 s'],
    ['Empurrar com a lombar em vez do glúteo'], 'hip-thrust', { leg_muscles: ['gluteos'] }),
  E('panturrilha-em-pe', 'Panturrilha em pé', 'legs', 'panturrilhas', 'isolador', [[]], false,
    ['Ponta dos pés em um degrau', 'Desça alongando e suba até o máximo, pausa no topo'],
    ['Quicar no fundo', 'Amplitude curta'], 'panturrilha-sentado', { leg_muscles: ['panturrilhas'] }),
  E('panturrilha-sentado', 'Panturrilha sentado', 'legs', 'panturrilhas', 'isolador', [['maquinas'], ['halteres', 'banco']], false,
    ['Carga sobre os joelhos', 'Amplitude completa e controlada'],
    ['Movimento rápido sem pausa'], 'panturrilha-em-pe', { leg_muscles: ['panturrilhas'] }),

  // ---------------- superiores: empurrar
  E('supino-reto', 'Supino reto com barra', 'upper', 'peito', 'empurrar-horizontal', [['barra', 'anilhas', 'banco']], true,
    ['Escápulas retraídas e pés firmes', 'Desça a barra até a linha do peito com cotovelos a ~45°', 'Empurre em linha levemente diagonal'],
    ['Cotovelos abertos a 90°', 'Quicar a barra no peito', 'Tirar o quadril do banco'], 'supino-halteres'),
  E('supino-halteres', 'Supino com halteres', 'upper', 'peito', 'empurrar-horizontal', [['halteres', 'banco']], true,
    ['Halteres alinhados ao peito', 'Desça controlando até alongar o peitoral', 'Suba sem bater os halteres'],
    ['Amplitude curta', 'Perder a retração das escápulas'], 'flexao'),
  E('supino-inclinado', 'Supino inclinado com halteres', 'upper', 'peito', 'empurrar-horizontal', [['halteres', 'banco']], true,
    ['Banco a 30°', 'Cotovelos a ~45° do tronco', 'Controle na descida'],
    ['Inclinação alta demais vira ombro'], 'flexao'),
  E('flexao', 'Flexão de braços', 'upper', 'peito', 'empurrar-horizontal', [[]], true,
    ['Corpo em linha reta, abdome firme', 'Desça o peito até perto do chão', 'Cotovelos a ~45°'],
    ['Quadril caindo', 'Cabeça projetada à frente'], 'supino-halteres'),
  E('desenvolvimento-barra', 'Desenvolvimento em pé com barra', 'upper', 'ombros', 'empurrar-vertical', [['barra', 'anilhas']], true,
    ['Glúteos e abdome contraídos', 'Barra sobe rente ao rosto e termina sobre o meio do pé', 'Cabeça passa à frente da barra no topo'],
    ['Arquear a lombar', 'Empurrar a barra para frente'], 'desenvolvimento-halteres'),
  E('desenvolvimento-halteres', 'Desenvolvimento com halteres', 'upper', 'ombros', 'empurrar-vertical', [['halteres']], true,
    ['Sentado ou em pé, abdome firme', 'Suba até quase estender os cotovelos', 'Desça até a altura das orelhas'],
    ['Compensar com a lombar'], 'flexao-pike'),
  E('flexao-pike', 'Flexão pike', 'upper', 'ombros', 'empurrar-vertical', [[]], true,
    ['Quadril alto em V invertido', 'Desça a cabeça entre as mãos'],
    ['Cotovelos abertos demais'], 'desenvolvimento-halteres'),
  E('elevacao-lateral', 'Elevação lateral', 'upper', 'ombros', 'isolador', [['halteres'], ['polia'], ['elasticos']], false,
    ['Cotovelos levemente flexionados', 'Suba até a linha dos ombros', 'Desça em 2 s'],
    ['Balançar o tronco', 'Subir encolhendo o trapézio'], 'elevacao-lateral'),
  E('triceps-polia', 'Tríceps na polia', 'upper', 'triceps', 'isolador', [['polia'], ['elasticos']], false,
    ['Cotovelos colados ao corpo', 'Estenda totalmente e volte controlado'],
    ['Mover os ombros', 'Usar o peso do corpo'], 'triceps-frances'),
  E('triceps-frances', 'Tríceps francês com halter', 'upper', 'triceps', 'isolador', [['halteres']], false,
    ['Cotovelos apontando para cima', 'Desça atrás da cabeça e estenda'],
    ['Abrir os cotovelos'], 'triceps-polia'),
  E('mergulho-banco', 'Mergulho no banco', 'upper', 'triceps', 'empurrar-vertical', [['banco']], true,
    ['Mãos no banco atrás do corpo', 'Desça até ~90° nos cotovelos'],
    ['Descer demais e forçar o ombro'], 'triceps-frances'),

  // ---------------- superiores: puxar
  E('remada-curvada', 'Remada curvada com barra', 'upper', 'costas', 'puxar-horizontal', [['barra', 'anilhas']], true,
    ['Tronco inclinado ~45°, coluna neutra', 'Puxe a barra em direção ao umbigo', 'Desça controlando'],
    ['Usar impulso do tronco', 'Arredondar as costas'], 'remada-unilateral'),
  E('remada-unilateral', 'Remada unilateral com halter', 'upper', 'costas', 'puxar-horizontal', [['halteres', 'banco'], ['halteres']], true,
    ['Mão e joelho apoiados', 'Puxe o halter em direção ao quadril', 'Escápula se move junto'],
    ['Girar o tronco', 'Puxar só com o bíceps'], 'remada-elastico'),
  E('remada-polia', 'Remada baixa na polia', 'upper', 'costas', 'puxar-horizontal', [['polia']], true,
    ['Tronco estável', 'Puxe até o abdome juntando as escápulas'],
    ['Balançar o tronco para trás'], 'remada-unilateral'),
  E('remada-elastico', 'Remada com elástico', 'upper', 'costas', 'puxar-horizontal', [['elasticos']], false,
    ['Elástico na altura do peito', 'Puxe juntando as escápulas'],
    ['Encolher os ombros'], 'remada-unilateral'),
  E('remada-anilha', 'Remada curvada com anilha', 'upper', 'costas', 'puxar-horizontal', [['anilhas']], true,
    ['Tronco inclinado, coluna neutra', 'Puxe a anilha até o abdome'], ['Usar impulso do tronco'], 'remada-unilateral'),
  E('remada-invertida', 'Remada invertida', 'upper', 'costas', 'puxar-horizontal', [['barra', 'rack'], ['barra_fixa']], true,
    ['Corpo em linha sob a barra baixa', 'Puxe o peito até a barra'], ['Quadril caindo'], 'remada-unilateral'),
  E('superman', 'Superman (extensão lombar no chão)', 'upper', 'costas', 'isolador', [[]], false,
    ['De bruços, eleve braços e peito sem forçar o pescoço', 'Segure 2 s no topo'], ['Elevar com impulso'], 'remada-elastico'),
  E('barra-fixa', 'Barra fixa', 'upper', 'costas', 'puxar-vertical', [['barra_fixa']], true,
    ['Pegada pronada um pouco mais larga que os ombros', 'Puxe levando o peito à barra', 'Desça até estender os braços'],
    ['Balançar o corpo (kipping)', 'Meia amplitude'], 'puxada-frente'),
  E('puxada-frente', 'Puxada na frente (polia alta)', 'upper', 'costas', 'puxar-vertical', [['polia']], true,
    ['Peito aberto, puxe a barra até o alto do peito', 'Cotovelos para baixo e para trás'],
    ['Puxar atrás da nuca', 'Inclinar demais o tronco'], 'barra-fixa'),
  E('face-pull', 'Face pull', 'upper', 'ombros', 'puxar-horizontal', [['polia'], ['elasticos']], false,
    ['Corda na altura do rosto', 'Puxe abrindo as mãos ao lado das orelhas'],
    ['Usar carga alta e perder a técnica'], 'crucifixo-inverso'),
  E('crucifixo-inverso', 'Crucifixo inverso', 'upper', 'ombros', 'isolador', [['halteres']], false,
    ['Tronco inclinado, braços levemente flexionados', 'Abra até a linha dos ombros'],
    ['Usar impulso'], 'face-pull'),
  E('rosca-direta', 'Rosca direta', 'upper', 'biceps', 'isolador', [['barra'], ['halteres'], ['elasticos']], false,
    ['Cotovelos fixos ao lado do corpo', 'Suba sem balançar e desça em 2 s'],
    ['Balançar o tronco', 'Cotovelos indo para frente'], 'rosca-martelo'),
  E('rosca-martelo', 'Rosca martelo', 'upper', 'biceps', 'isolador', [['halteres']], false,
    ['Pegada neutra', 'Cotovelos fixos'],
    ['Movimento rápido sem controle'], 'rosca-direta'),

  // ---------------- core (ABS CHALLENGE)
  E('abdominal-crunch', 'Abdominal crunch', 'core', 'core', 'core-dinamico', [[]], false,
    ['Lombar apoiada, suba enrolando o tronco', 'Expire na subida'], ['Puxar o pescoço com as mãos'], 'dead-bug', { unit: 'reps' }),
  E('elevacao-pernas', 'Elevação de pernas deitado', 'core', 'core', 'core-dinamico', [[]], false,
    ['Lombar colada ao chão', 'Desça as pernas só até onde a lombar não sai do chão'], ['Arquear a lombar'], 'dead-bug', { unit: 'reps' }),
  E('bicicleta', 'Abdominal bicicleta', 'core', 'core', 'core-dinamico', [[]], false,
    ['Gire o tronco levando cotovelo ao joelho oposto', 'Ritmo controlado'], ['Movimento rápido e curto'], 'abdominal-crunch', { unit: 'reps' }),
  E('dead-bug', 'Dead bug', 'core', 'core', 'core-estabilidade', [[]], false,
    ['Lombar apoiada, braços e pernas a 90°', 'Estenda braço e perna opostos devagar'], ['Perder o contato da lombar'], 'prancha', { unit: 'reps' }),
  E('prancha', 'Prancha frontal', 'core', 'core', 'core-estabilidade', [[]], false,
    ['Cotovelos sob os ombros, corpo em linha', 'Contraia glúteos e abdome'], ['Quadril alto ou caído'], 'dead-bug', { unit: 'seconds' }),
  E('prancha-lateral', 'Prancha lateral', 'core', 'core', 'core-estabilidade', [[]], false,
    ['Cotovelo sob o ombro, quadril alto', 'Tempo dividido entre os lados'], ['Deixar o quadril cair'], 'prancha', { unit: 'seconds' }),
  E('hollow-hold', 'Hollow hold', 'core', 'core', 'core-estabilidade', [[]], false,
    ['Lombar no chão, braços e pernas estendidos', 'Se perder a lombar, dobre os joelhos'], ['Arquear a lombar'], 'dead-bug', { unit: 'seconds' }),
  E('pallof-press', 'Pallof press', 'core', 'core', 'core-estabilidade', [['polia'], ['elasticos']], false,
    ['De lado para a polia, empurre as mãos à frente', 'Resista à rotação'], ['Girar o tronco'], 'prancha-lateral', { unit: 'reps' }),
  E('mountain-climber', 'Mountain climber', 'core', 'core', 'core-dinamico', [[]], false,
    ['Posição de prancha alta', 'Leve os joelhos ao peito alternando'], ['Quadril alto demais'], 'bicicleta', { unit: 'reps' }),
];

export const BY_SLUG = Object.fromEntries(EXERCISES.map((e) => [e.slug, e]));
export const LEG_GROUPS = ['quadriceps', 'posteriores', 'gluteos', 'panturrilhas'];

export function hasEquipment(ex, equipment) {
  const have = new Set(equipment || []);
  return ex.requires.some((combo) => combo.every((k) => have.has(k)));
}

export function exerciseName(slug) {
  return BY_SLUG[slug]?.name || slug;
}

// Estimativa de 1RM (Epley), só para séries de até 10 repetições
export function estimate1RM(loadKg, reps) {
  if (!loadKg || !reps || reps < 1 || reps > 10) return null;
  return Math.round(loadKg * (1 + reps / 30) * 2) / 2;
}
