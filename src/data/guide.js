// Guia de Manutenção (seções 05, 06, 43 e 44). Etiquetas permanentes:
// astra = específico do Astra (conferido) · principio = princípio de oficina · sim = simulação (valores de jogo).
// Nenhuma ficha deste protótipo foi conferida em manual oficial do exemplar: torques, limites e índices são de jogo.
import { G } from '../ctx.js';
import { instOf } from '../state.js';
import { DEFS } from './parts.js';
import { norm } from '../util.js';

const S = () => G.state;
const ev = (slot, k) => Object.values(S().defects).some((d) => d.slot.startsWith(slot) && d.evidence[k]);
const svcBy = (slot) => Object.values(S().services).find((s) => s.slot.startsWith(slot));
const allChk = (i) => i && DEFS[i.def].links.every((l) => i.links[l.id] === 'checked');
const APP = 'Astra hatch 5 portas, mercado brasileiro, ano-modelo 1995, GLS 2.0 MPFI, câmbio manual de 5 marchas. Ficha de jogo, revisão 1.0 — sem documento oficial do exemplar conferido.';

export const CARDS = [
  {
    id: 'C01', title: 'A porta que fecha sem esforço', system: 'Carroceria', skill: 'porta', parts: ['door_FL', 'door_FR', 'door_RL', 'door_RR'], label: 'principio', practice: 'porta',
    symptoms: ['a porta não trava', 'raspa no paralama', 'fecho volta', 'porta caída', 'porta pesada'],
    fields: {
      aplicacao: APP + ' Lado esquerdo dianteiro. Variante 3 portas incompatível (porta mais longa).',
      problema: 'A porta raspa no paralama e o fecho volta. Função normal: fechar com um clique e manter a retenção. Hipóteses: chapa deformada, folga de articulação, batente fora de posição. Teste inicial que pode evitar compra: comparar folgas com o lado oposto.',
      preparacao: 'Suporte de porta, proteção de bordas, circuito da porta sem energização (alimentação simulada só na estação de teste). Ferramentas: espátula, alicate de presilha, PH2, T30, T25, soquetes 10 e 13, torquímetro, lâminas de folga.',
      acesso: 'Moldura da maçaneta interna (espátula) → parafuso oculto sob a moldura (PH2) → parafuso do apoio de braço → 6 presilhas do forro → conector do comando do vidro. Na coluna A: conector do chicote com trava primária e secundária.',
      desmontagem: 'Uma ação por etapa: forro para a bandeja; com a porta apoiada, conector da coluna A, limitador e quatro parafusos das dobradiças. A última fixação só sai com o suporte posicionado.',
      inspecao: 'Lâminas de folga nos quatro pontos de comparação: folga dianteira, folga traseira, linha da carroceria e nivelamento. Faixa aceita (jogo): 4,0 ± 1,5 mm nas folgas; 0 ± 3 mm na altura; 0 ± 2 mm no nivelamento.',
      decisao: 'Chapa vincada no reforço com dobradiça deformada: substituir. A porta de reposição vem sem forro, fechadura, máquina de vidro e maçaneta: transferir os aprovados na bancada.',
      montagem: 'Apresentar a porta no suporte, encostar os parafusos das dobradiças, limitador, conector (fechar a trava secundária). Conferir o movimento, regular nos pontos reguláveis com os parafusos afrouxados e dar o aperto final: dobradiças 25 N·m, limitador 10 N·m, fechadura 7 N·m (valores de simulação). Depois o forro.',
      validacao: 'Abertura até o limitador (25), fechamento e trava (25), alinhamento em 4 pontos (até 10 cada) e vedação/acabamento (10). Falha crítica: não trava ou vidro intermitente ao mover a porta.',
      registro: 'Sintoma, folgas antes e depois, causa confirmada, peças transferidas, torques aplicados e o que foi aprendido.',
    },
    steps: [
      { t: 'Testar o fechamento e comparar as frestas com o lado oposto (lâminas de folga).', why: 'A inspeção inicial confirma se a porta precisa ser trocada.', tool: 'Lâminas de folga', done: () => ev('door_FL', 'gap') && ev('door_FL', 'close') || !!svcBy('door_FL')?.basePaid },
      { t: 'Conferir lado, carroceria e o que vem na compra. Mapear itens a transferir.', why: 'A porta de reposição vem sem acabamento interno.', tool: 'Loja', done: () => Object.values(S().inst).some((i) => i.item === 'porta_de') },
      { t: 'Abrir a porta, posicionar o suporte e retirar o forro: moldura, parafuso oculto, parafuso do apoio, presilhas e conector do comando.', why: 'Cada item vai para a bandeja correspondente.', tool: 'Suporte de porta, espátula, PH2, alicate de presilha', done: () => { const d = instOf('door_FL'); return !d || d.item !== 'orig' || !d.children.trim; } },
      { t: 'Com a porta apoiada, soltar conector da coluna A, limitador e dobradiças. Levar à bancada e transferir fechadura, máquina de vidro e maçaneta.', why: 'Só componentes aprovados passam para a porta nova.', tool: 'Soquetes 10 e 13, T30, T25', done: () => Object.values(S().inst).some((i) => i.item === 'porta_de' && i.children.lock && i.children.regulator && i.children.handle) },
      { t: 'Recolocar a porta, restaurar o conector com a trava secundária e conferir o movimento antes do acabamento. Regular e dar o aperto final.', why: 'Ajuste só os pontos reguláveis desta versão.', tool: 'Torquímetro', done: () => { const d = instOf('door_FL'); return d && d.item !== 'orig' && allChk(d); } },
      { t: 'Montar o forro e repetir abertura, fechamento, trava, maçanetas, vidro e funções elétricas.', why: 'O teste paga pela qualidade alcançada.', tool: '—', done: () => !!svcBy('door_FL')?.tested },
    ],
    hints: ['Comece pelo sintoma: feche a porta e observe onde ela encosta.', 'A ficha de acesso ao forro começa pela moldura da maçaneta: há um parafuso escondido atrás dela.', 'Afrouxe levemente os parafusos das dobradiças para regular; o aperto final vem depois, com o torquímetro.'],
  },
  {
    id: 'M01', title: 'A primeira partida', system: 'Elétrica e partida', skill: 'partida', parts: ['battery', 'engine'], label: 'principio',
    symptoms: ['só dá um clique', 'a chave faz clique e não gira', 'não gira', 'luzes enfraquecem', 'painel pisca'],
    fields: {
      aplicacao: APP + ' Bateria 12 V no lado esquerdo do cofre.',
      problema: 'A chave faz clique e não gira. Hipóteses: carga insuficiente, conexão resistiva, comando ou motor de partida. Evidência: alimentação sob solicitação, perdas nos cabos e presença do comando.',
      preparacao: 'Óculos e luvas. Motor desligado, chave fora. Ferramentas: multímetro (V⎓), testador de bateria, escova de terminais, soquetes 10 e 13, torquímetro.',
      acesso: 'Capô aberto. Polos e terminais à vista; barra de fixação na base.',
      desmontagem: 'Negativo primeiro (a ferramenta não fecha curto na carroceria), depois positivo, depois a barra de fixação.',
      inspecao: 'Tensão em repouso entre os polos; tensão nos polos durante a partida; perda no cabo positivo (polo + ao terminal 30) e na massa (bloco ao polo −) sob carga. Teste de capacidade. Limites de jogo: partida exige mais de 9,0 V nos polos.',
      decisao: 'Só descarga: recarregar e retestar. Capacidade reprovada: substituir. Perda alta num cabo: localizar o trecho antes de comprar.',
      montagem: 'Conferir compatibilidade, posição dos polos, dimensões e suporte. Limpar polos. Positivo primeiro, negativo por último. Terminais 5 N·m, barra 12 N·m (simulação). O jogo confere a polaridade antes de permitir energia.',
      validacao: 'Repetir a solicitação, observar o giro e testar a carga com consumidores ligados (≈14 V nos polos). Uma partida bem-sucedida sozinha não encerra a revisão.',
      registro: 'Leituras com unidade, posição das pontas, carga e condição de chave.',
    },
    steps: [
      { t: 'Girar a chave e registrar o clique, o enfraquecimento das luzes e a ausência de giro.', why: 'O sintoma separa "não gira" de "gira e não pega".', tool: 'Chave', done: () => !!S().flags.keyTried },
      { t: 'Medir a tensão em repouso entre os polos (V⎓).', why: 'Indica carga, não capacidade.', tool: 'Multímetro', done: () => ev('battery', 'rest') || !!svcBy('battery')?.basePaid },
      { t: 'Medir sob carga: polos durante a partida e perdas nos cabos; ou usar o testador de capacidade.', why: 'O ensaio sob carga revela o que a tensão em repouso esconde.', tool: 'Multímetro / testador', done: () => (ev('battery', 'load') && ev('battery', 'drop')) || !!svcBy('battery')?.basePaid },
      { t: 'Capacidade reprovada: soltar negativo, positivo e a barra; retirar a bateria.', why: 'Negativo primeiro evita curto.', tool: 'Soquetes 10 e 13', done: () => !instOf('battery') || instOf('battery').item !== 'orig' },
      { t: 'Instalar a compatível, limpar polos, ligar positivo e depois negativo, apertos da ficha.', why: 'Polaridade conferida antes de energizar.', tool: 'Escova, torquímetro', done: () => !!svcBy('battery')?.basePaid },
      { t: 'Dar a partida e medir ≈14 V nos polos com o motor funcionando e os faróis ligados.', why: 'Contraprova do sistema de carga.', tool: 'Multímetro', done: () => !!svcBy('battery')?.tested },
    ],
    hints: ['Uma bateria pode ter tensão e não ter capacidade.', 'Meça durante a partida: a tensão nos polos desaba?', 'Compare a perda nos cabos com a queda na própria bateria.'],
  },
  {
    id: 'R01', title: 'Pneu dianteiro direito reprovado', system: 'Rodas, freios e transmissão', skill: 'pneu', parts: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'], label: 'principio', practice: 'balanceamento',
    symptoms: ['pneu careca', 'sulco gasto', 'depois da batida começou a vibrar', 'vibra', 'puxa para a direita'],
    fields: {
      aplicacao: APP + ' Pneus 175/65 R14, quatro parafusos por roda.',
      problema: 'O pneu reprova na inspeção. Descobrir se o desgaste é uniforme, se a roda tem dano e se há razão para investigar geometria antes de montar outra unidade.',
      preparacao: 'Carro no chão para quebrar o aperto; elevador com apoios nos pontos aprovados da ficha e travas. Ferramentas: medidor de sulco, soquete 17, torquímetro, calibrador, estação de pneus.',
      acesso: 'Roda pelo lado externo. Parte inferior só com o elevador travado.',
      desmontagem: 'Meia volta em cada parafuso no chão → elevar e travar → soltar e remover a roda. A bandeja registra posição e orientação.',
      inspecao: 'Sulco em três posições (interno, centro, externo) e comparação com o mesmo eixo. Limite de jogo: 2,2 mm (não é o limite legal).',
      decisao: 'Troca individual só com o eixo aprovado e mesma medida. Desgaste desigual pede geometria antes.',
      montagem: 'Desmontar, inspecionar aro e válvula, montar, assentar talões, calibrar 30 psi (simulação) e balancear até resíduo ≤ 5 g por plano. Encostar os parafusos, descer e apertar em estrela: 110 N·m (simulação).',
      validacao: 'Ensaio de rolagem: se vibrar, comparar balanceamento, geometria e desvio da roda antes de liberar.',
      registro: 'Sulcos, pressão, pesos aplicados, resíduo e torques.',
    },
    steps: [
      { t: 'Medir o sulco em mais de uma posição e comparar com o pneu do mesmo eixo.', why: 'Separa desgaste normal de problema de geometria.', tool: 'Medidor de sulco', done: () => ev('wheel_FR', 'tread') && ev('wheel_FR', 'tread_opp') || !!svcBy('wheel_FR')?.basePaid },
      { t: 'Conferir compatibilidade e comprar o mesmo pneu do lado oposto.', why: 'A troca individual só é aceita com o eixo aprovado.', tool: 'Loja', done: () => Object.values(S().inst).some((i) => i.item === 'pneu') },
      { t: 'Quebrar o aperto com a roda no chão; posicionar os apoios, elevar e travar.', why: 'Com a roda no ar, ela gira junto.', tool: 'Soquete 17, elevador', done: () => !instOf('wheel_FR') || (S().car.lift.locked && S().car.lift.h > 0.2) || !!svcBy('wheel_FR')?.basePaid },
      { t: 'Remover a roda e, na estação, desmontar, inspecionar, montar o pneu novo, calibrar e balancear.', why: 'A máquina mede; cabe a você corrigir.', tool: 'Estação de pneus', done: () => Object.values(S().inst).some((i) => i.item === 'pneu' && i.meta.residual) },
      { t: 'Reinstalar, descer o carro e dar o aperto final em estrela.', why: 'Aperto final com a roda apoiada.', tool: 'Torquímetro', done: () => !!svcBy('wheel_FR')?.basePaid },
      { t: 'Ensaio de rolagem na estação controlada.', why: 'A rodovia não é o primeiro ensaio de um reparo crítico.', tool: '—', done: () => !!svcBy('wheel_FR')?.tested },
    ],
    hints: ['Meça mais de um ponto do mesmo pneu.', 'Meça também o pneu do outro lado do eixo.', 'O aperto final é em estrela e com o carro no chão.'],
  },
  {
    id: 'E01', title: 'Aula prática de queda de tensão', system: 'Elétrica automotiva', skill: 'queda', parts: ['headlight_L', 'headlight_R'], label: 'principio', practice: 'E01',
    symptoms: ['a luz está fraca de um lado', 'farol fraco', 'lâmpada fraca', 'queda de tensão', 'massa ruim'],
    fields: {
      aplicacao: 'Bancada didática genérica. Os números são um exemplo de bancada, sem associação a pinos, cores ou limites de fábrica.',
      problema: 'O farol direito acende mais fraco. Hipóteses: lâmpada, alimentação ou retorno à massa.',
      preparacao: 'Fonte de bancada 12,6 V com limitação de corrente. Multímetro em V⎓. Isolamento da bancada antes de reparar.',
      acesso: 'Pontos identificados no desenho didático: fonte, entrada da lâmpada, saída da lâmpada e trechos do retorno.',
      desmontagem: 'Nenhuma até localizar a perda.',
      inspecao: 'Com os dois faróis acesos: queda na alimentação (fonte → entrada), tensão sobre a lâmpada e queda no retorno (saída → negativo). Exemplo: esquerdo 0,20 / 12,30 / 0,10 V; direito 0,20 / 10,60 / 1,80 V.',
      decisao: 'O trecho com maior diferença leva ao terminal resistivo. Verificar a hipótese em vez de comprar a lâmpada.',
      montagem: 'Isolar, examinar e recuperar a conexão com o método da ficha (crimpagem), restabelecer as proteções.',
      validacao: 'Repetir as mesmas medições: o lado direito volta a 0,20 / 12,30 / 0,10 V. Contraprova com o ramal em movimento.',
      registro: 'A lâmpada recuperou 1,70 V quando a perda no retorno diminuiu o mesmo valor.',
    },
    steps: [
      { t: 'Acionar os dois faróis e registrar as hipóteses: lâmpada, alimentação, retorno.', done: () => false },
      { t: 'Multímetro em tensão contínua; comparar os dois ramos sob a mesma carga.', done: () => false },
      { t: 'Medir queda na alimentação, tensão na lâmpada e queda no retorno.', done: () => false },
      { t: 'Localizar a perda por segmentos; o trecho com maior diferença leva ao terminal.', done: () => false },
      { t: 'Isolar, recuperar a conexão e repetir o teste nas mesmas condições.', done: () => false },
    ],
    hints: ['Some as três leituras de cada ramo: o total é a tensão da fonte.', 'Compare o retorno dos dois lados.', 'Meça o retorno por trechos até achar o salto.'],
  },
  {
    id: 'F02', title: 'O farol acende, mas ilumina mal', system: 'Iluminação', skill: 'iluminacao', parts: ['headlight_L', 'headlight_R'], label: 'principio',
    symptoms: ['farol amarelado', 'lente opaca', 'ilumina mal', 'facho torto', 'facho mudou'],
    fields: {
      aplicacao: APP + ' Faróis retangulares, lâmpada de duplo filamento.',
      problema: 'O farol acende, mas ilumina mal. Conferir alimentação, lente, refletor, lâmpada, assentamento e suporte.',
      preparacao: 'Fita de mascaramento para proteger a pintura vizinha; abrasivos finos; politriz; regulador de faróis.',
      acesso: 'Lente pela frente; parafusos e conector com o capô aberto.',
      desmontagem: 'Para trocar: conector, três parafusos (10 mm).',
      inspecao: 'Comparar o facho com o lado oposto na mesma distância.',
      decisao: 'Lente opaca: recuperar (polimento) ou substituir. Facho deslocado: regular. Aba quebrada: substituir.',
      montagem: 'Uma lâmpada mal encaixada distorce o facho mesmo com tensão normal: corrigir o assentamento antes da regulagem.',
      validacao: 'Recorte e direção comparados com a referência aprovada no regulador.',
      registro: 'Facho antes e depois, método usado.',
    },
    steps: [
      { t: 'Acender os faróis e comparar o facho com o lado oposto.', done: () => ev('headlight_R', 'beam') },
      { t: 'Inspecionar a lente e decidir: recuperar ou substituir.', done: () => !!svcBy('headlight_R') },
      { t: 'Proteger a pintura, lixar, polir e aplicar verniz.', done: () => !!svcBy('headlight_R')?.workDone },
      { t: 'Repetir a comparação do facho.', done: () => !!svcBy('headlight_R')?.tested },
    ],
    hints: ['A lente amarelada espalha a luz.', 'Proteja a pintura antes de lixar.', 'Polimento uniforme, sem pular áreas.'],
  },
  {
    id: 'F01', title: 'Funilaria, pintura e acabamento', system: 'Funilaria e pintura', skill: 'pintura', parts: ['hood', 'bumper_F', 'bumper_R', 'fender_L', 'fender_R', 'quarter_L', 'quarter_R', 'tailgate', 'door_FL', 'door_FR', 'door_RL', 'door_RR', 'roof'], label: 'principio',
    symptoms: ['riscado', 'desbotado', 'amassado', 'arranhão', 'pintura'],
    fields: {
      aplicacao: APP + ' Vinho metálico.',
      problema: 'Arranhão de verniz, deformação da chapa, plástico rachado e suporte rompido são defeitos diferentes. Um acabamento perfeito não corrige uma fixação quebrada.',
      preparacao: 'Máscara de pintura (EPI), ventilação simulada, fita de mascaramento, abrasivos, kit de retoque.',
      acesso: 'Peças removíveis vão ao suporte de peças; painéis fixos com o carro protegido.',
      desmontagem: 'Registrar a posição antes de soltar fixadores e conexões.',
      inspecao: 'Luz rasante mostra riscos remanescentes, degraus e áreas desprotegidas.',
      decisao: 'Superficial: preparar e pintar. Amassado: funilaria e massa antes. Dano estrutural: avaliação especializada.',
      montagem: 'Controlar direção, distância, ritmo e sobreposição das passadas. Cobertura insuficiente deixa manchas; acúmulo cria escorrimento.',
      validacao: 'Fixação, uniformidade, brilho e tonalidade em dois tipos de luz.',
      registro: 'Camadas, tempo de cura e comparação com a amostra envelhecida.',
    },
    steps: [
      { t: 'Inspecionar com a lâmpada e decidir a intervenção.', done: () => false },
      { t: 'Lixar e mascarar as áreas vizinhas.', done: () => false },
      { t: 'Pintar em passadas sobrepostas e avançar o tempo de cura.', done: () => false },
      { t: 'Conferir em luz rasante e difusa.', done: () => false },
    ],
    hints: ['Distância constante evita manchas.', 'Não insista no mesmo ponto: escorre.', 'Confira a borda mascarada.'],
  },
  {
    id: 'A01', title: 'A temperatura sobe no trânsito', system: 'Lubrificação e arrefecimento', skill: 'arrefecimento', parts: ['radiator'], label: 'principio',
    symptoms: ['aquece quando o trânsito para', 'esquenta', 'temperatura alta', 'vazamento de água', 'perde água'],
    fields: {
      aplicacao: APP,
      problema: 'Distinguir quantidade, condição e funcionamento. Completar o reservatório não corrige a causa.',
      preparacao: 'Motor frio: impedir a abertura de circuito quente ou pressurizado. Bandeja coletora, testador de pressão.',
      acesso: 'Capô aberto; radiador atrás da grade.',
      desmontagem: 'Drenar na bandeja, abraçadeiras superior e inferior, conector da ventoinha, suportes.',
      inspecao: 'Sinais de perda, mangueiras, conexões; teste de estanqueidade.',
      decisao: 'Perda no núcleo: substituir o radiador.',
      montagem: 'Rotina de recomposição e remoção de ar depois de abrir o circuito.',
      validacao: 'Repetir a condição inicial, conferir estabilização e reavaliar a frio.',
      registro: 'Curva de temperatura e intervalo entre eventos.',
    },
    steps: [{ t: 'Teste de estanqueidade com o motor frio.', done: () => ev('radiator', 'pressure') }, { t: 'Drenar, substituir e completar com sangria.', done: () => !!svcBy('radiator')?.basePaid }, { t: 'Repetir a condição e conferir.', done: () => !!svcBy('radiator')?.tested }],
    hints: ['Completar o nível não fecha o vazamento.', 'Pressão que cai indica perda.', 'Depois de abrir o circuito, sangre o ar.'],
  },
  {
    id: 'L01', title: 'Aviso de óleo e troca', system: 'Lubrificação e arrefecimento', skill: 'lubrificacao', parts: ['engine'], label: 'principio',
    symptoms: ['aviso de óleo', 'luz do óleo', 'óleo escuro', 'troca de óleo'],
    fields: {
      aplicacao: APP,
      problema: 'O painel diferencia nível, condição do lubrificante e alerta de pressão. A troca de um sensor exige evidência.',
      preparacao: 'Bandeja coletora, chave de filtro, soquete 17, carro elevado e travado.',
      acesso: 'Bujão e filtro pela parte inferior.',
      desmontagem: 'Drenar, remover filtro; arruela do bujão é de uso único.',
      inspecao: 'Vareta: nível e condição.',
      decisao: 'Óleo degradado: troca com filtro.',
      montagem: 'Bujão com arruela nova, filtro, completar e conferir estanqueidade.',
      validacao: 'Nível dentro da faixa e sem vazamento depois de funcionar.',
      registro: 'Lote e quilometragem virtual ligados ao próximo serviço. O descarte encerra a tarefa.',
    },
    steps: [{ t: 'Conferir na vareta.', done: () => ev('engine', 'oil_check') }, { t: 'Trocar óleo e filtro.', done: () => false }, { t: 'Conferir nível e vazamentos.', done: () => false }],
    hints: ['Nível e condição são leituras diferentes.', 'A arruela não é reaproveitada.', 'Confira de novo depois de funcionar.'],
  },
  {
    id: 'REV', title: 'Revisão a cada 5 km', system: 'Preventiva', skill: 'preventiva', parts: [], label: 'sim',
    symptoms: ['revisão', 'inspeção periódica', 'preventiva'],
    fields: { aplicacao: 'Desafio virtual: a cada 5 km acumulados surge uma inspeção remunerada (base 20, até 110 Cr).', problema: 'Planejar a revisão por evidência.', preparacao: 'Medidor de sulco, vareta, faróis.', acesso: '—', desmontagem: '—', inspecao: 'Sulco dos quatro pneus, óleo, arrefecimento, combustível e luzes.', decisao: 'Itens abaixo do limite abrem novos serviços.', montagem: '—', validacao: 'Registrar e conferir cada item.', registro: 'Leituras e quilometragem.' },
    steps: [{ t: 'Medir os quatro pneus.', done: () => false }, { t: 'Conferir níveis.', done: () => false }, { t: 'Testar as luzes e registrar.', done: () => false }],
  },
  {
    id: 'M02', title: 'Gira, mas não pega', system: 'Motor, partida e alimentação', skill: 'partida', parts: ['engine'], label: 'principio',
    symptoms: ['o motor gira mas não pega', 'gira mas não pega', 'não pega', 'pega e morre'],
    fields: { aplicacao: 'Princípio de oficina. Central Bosch Motronic M1.5.2 é uma pista do catálogo para 1995–1998: confirmar etiqueta, diagrama e variante brasileira antes de adotar.', problema: 'Alimentação da injeção, referência de rotação, ignição, combustível ou condição mecânica.', preparacao: 'Estação ventilada, sem vazamento de combustível.', acesso: '—', desmontagem: '—', inspecao: 'Separar o que a central recebe do que ela comanda; escolher o próximo ensaio pela evidência.', decisao: 'Não recomendar outra bateria se o motor já gira.', montagem: '—', validacao: 'Partida, marcha lenta e repetição a quente.', registro: '"O motor agora gira. A partida continua sem combustão." abre uma segunda investigação.' },
    steps: [{ t: 'Confirmar que o motor gira na velocidade normal.', done: () => false }, { t: 'Separar alimentação, referência, ignição e combustível.', done: () => false }],
  },
  {
    id: 'C02', title: 'O vidro falha quando abro a porta', system: 'Elétrica automotiva', skill: 'porta', parts: ['door_FL', 'door_FR'], label: 'principio',
    symptoms: ['o vidro falha quando abro a porta', 'vidro intermitente', 'chicote da porta', 'mau contato'],
    fields: { aplicacao: 'Princípio de oficina para conectores com trava primária e secundária.', problema: 'Mau contato no chicote móvel, interruptor ou mecanismo preso.', preparacao: 'Registrar a rota antes de desmontar; fotografar cavidades ocupadas.', acesso: 'Conector da coluna A e passa-fio.', desmontagem: 'Separar pelo corpo do conector.', inspecao: 'Repetir o comando em ângulos distintos e comparar o sinal com o movimento.', decisao: 'Terminal recuado: reinserir e travar; rompimento: reparar com método da ficha.', montagem: 'Inserir na cavidade identificada, conferir a trava, prender o ramal nas guias.', validacao: 'Executar a função sob carga e repetir o movimento em todo o curso.', registro: 'Instante da interrupção guardado no gráfico.' },
    steps: [{ t: 'Comandar o vidro com a porta parada e em movimento.', done: () => false }, { t: 'Conferir a trava secundária do conector.', done: () => false }],
  },
  {
    id: 'GEO', title: 'Puxa para um lado', system: 'Direção e suspensão', skill: 'geometria', parts: ['wheel_FL', 'wheel_FR'], label: 'principio',
    symptoms: ['puxa para a direita', 'puxa para a esquerda', 'volante torto', 'desalinhado'],
    fields: { aplicacao: 'Princípio de oficina.', problema: 'Convergência fora após impacto na roda ou no canto dianteiro.', preparacao: 'Alinhador, carro nivelado, pneus calibrados.', acesso: 'Terminais de direção.', desmontagem: '—', inspecao: 'Convergência medida no alinhador.', decisao: 'Regular a convergência; peça empenada exige troca.', montagem: 'Ajustar e travar as contraporcas.', validacao: 'Rolagem sem desvio.', registro: 'Antes e depois.' },
    steps: [{ t: 'Medir no alinhador.', done: () => false }, { t: 'Regular e travar.', done: () => false }],
  },
  {
    id: 'P01', title: 'Fuga de pressão ou problema de mapa?', system: 'Preparação', skill: 'preparacao', parts: [], label: 'sim',
    symptoms: ['demora a responder', 'turbo não enche', 'retomada lenta', 'mangote'],
    fields: { aplicacao: 'Projeto virtual. Não há conexão com central física.', problema: 'Após instalar o turbo, a retomada demora. O botão "Mais potência" não existe: o resultado depende do que o carro mediu.', preparacao: 'Ensaio A com mapa-base, condições térmicas e carga definidas.', acesso: 'Linhas de pressurização.', desmontagem: '—', inspecao: 'Sobrepor pressão solicitada e medida. Divergência persistente: estanqueidade, atuador e sensor antes de editar.', decisao: 'Corrigir o mangote que perdeu vedação e gravar B sem mudar o mapa.', montagem: '—', validacao: 'Comparar A e B isola o efeito do conserto.', registro: 'Curvas de torque, resposta, consumo, temperatura, pressão e lambda.' },
    steps: [{ t: 'Salvar o ensaio A.', done: () => false }, { t: 'Investigar a estanqueidade.', done: () => false }, { t: 'Gravar B sem mudar o mapa.', done: () => false }],
  },
  {
    id: 'P02', title: 'Leitura e edição do mapa', system: 'Preparação', skill: 'preparacao', parts: [], label: 'sim',
    symptoms: ['tranco', 'tranco em rotação média', 'mapa', 'remap'],
    fields: { aplicacao: 'Índices didáticos de comando, sem unidade física.', problema: 'Tranco quando a carga sobe em rotação intermediária.', preparacao: 'Duplicar a versão antes de editar.', acesso: 'Notebook de serviço.', desmontagem: '—', inspecao: 'Congelar o registro no instante do tranco; ver a célula ativa e as vizinhas.', decisao: 'Interpolar entre 36 e 44 propõe 40 no centro (diferença de 18).', montagem: '—', validacao: 'Repetir a subida de carga; testar a descida e as células adjacentes.', registro: '"Adotei a versão B porque eliminou o tranco nas duas passagens sem disparar proteção."' },
    steps: [{ t: 'Congelar o registro no tranco.', done: () => false }, { t: 'Duplicar e interpolar.', done: () => false }, { t: 'Repetir e aprovar.', done: () => false }],
  },
  // fundamentos
  { id: 'F-MASSA', title: 'O que é massa?', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['o que é massa', 'terra', 'aterramento', 'retorno'], fields: { aplicacao: 'Qualquer veículo com negativo na carroceria.', problema: 'O circuito precisa voltar à fonte. Em muitos carros o retorno usa a carroceria e o bloco: é a "massa" (também chamada de terra).', inspecao: 'Uma massa ruim aparece como queda de tensão no retorno sob carga, não necessariamente num teste de continuidade.', decisao: '—', registro: '—' }, steps: [] },
  { id: 'F-TORQ', title: 'Como ler o torquímetro?', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['torquímetro', 'como ler o torquímetro', 'torque', 'aperto'], fields: { aplicacao: 'Torquímetro de estalo.', problema: 'Ajuste o valor da ficha na escala, gire de forma contínua e pare no estalo. O torquímetro não serve para soltar.', inspecao: 'Conferir a unidade (N·m) e a faixa da ferramenta.', decisao: 'Valor e unidade vêm da ficha validada; neste protótipo, os valores são de simulação.', registro: 'O jogo registra o valor aplicado por ponto e a ordem (estrela nas rodas).' }, steps: [] },
  { id: 'F-MULT', title: 'Multímetro: funções, bornes e segurança', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['multímetro', 'como medir tensão', 'continuidade', 'resistência', 'bornes'], fields: { aplicacao: 'Multímetro digital de bancada.', problema: 'Tensão: pontas em paralelo, circuito energizado; inverter as pontas inverte o sinal. Resistência e continuidade: trecho desenergizado e isolado. Corrente: nunca ligue a entrada de corrente entre os polos da fonte.', inspecao: 'Registrar leitura com unidade, posição das pontas, carga, condição de chave e instante. Recusar conclusão com contato instável.', decisao: '—', registro: 'Referências conceituais: manual do fabricante do instrumento e notas sobre queda de tensão.' }, steps: [] },
  { id: 'F-ELEV', title: 'Segurança na elevação', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['elevador', 'macaco', 'cavalete', 'pontos de apoio'], fields: { aplicacao: 'Elevador da oficina virtual.', problema: 'Identificar os pontos aprovados para o exemplar, imobilizar e validar apoios e travas. O acesso inferior fica bloqueado com o carro sustentado só pelo macaco.', inspecao: '"Sem apoio confirmado. O carro pode cair. Volte à preparação e confira os pontos de apoio indicados na ficha."', decisao: '—', registro: 'Base de segurança: referências de segurança em reparação automotiva e apoio de veículos elevados.' }, steps: [] },
  { id: 'F-FIX', title: 'Fixadores: soltar e montar', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['parafuso', 'espanou', 'ponta não assenta', 'fixador'], fields: { aplicacao: 'Todos os fixadores do jogo.', problema: 'Soltar: aproximar a ferramenta certa, ouvir o encaixe, girar em arco; a catraca volta sem mover a rosca. Montar: iniciar o engate à mão; resistência cedo demais sugere desalinhamento. Só depois de assentar aplique o aperto da ficha.', inspecao: 'Estados: preso, na bandeja, danificado, assentado sem conferência, conferido.', decisao: 'Insistir com a ponta errada pode espanar o fixador.', registro: 'Mexer num ponto conferido invalida só os testes dependentes.' }, steps: [] },
  { id: 'F-CONN', title: 'Conectores: trava primária e secundária', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['conector', 'trava secundária', 'terminal recuado', 'trava do conector'], fields: { aplicacao: 'Conectores com dupla trava.', problema: 'A trava faz clique, mas o terminal pode recuar ao unir as fichas se a trava secundária ficar aberta: funciona parado e falha em movimento.', inspecao: 'Conferir a trava secundária e a rota do ramal em todo o curso.', decisao: '—', registro: '—' }, steps: [] },
  { id: 'F-DIAG', title: 'Diagnosticar antes de gastar', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['diagnóstico', 'hipótese', 'antes de comprar'], fields: { aplicacao: 'Todo o jogo.', problema: 'O mesmo sintoma admite causas diferentes. Reproduza a queixa, escolha uma hipótese e um teste capaz de separá-la das demais. A falha existe antes da primeira medição e fica estável até algo mudar.', inspecao: 'Teste incompleto informa o que faltou. Fora da faixa: "Rever montagem", "Medir outro trecho" ou "Reavaliar hipótese".', decisao: 'Uma boa medição que evita uma compra cara também é paga.', registro: '—' }, steps: [] },
  { id: 'F-ROT', title: 'O que pode ser ensinado como real', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['etiqueta', 'específico do astra', 'simulação', 'fonte'], fields: { aplicacao: 'Etiquetas do guia.', problema: 'Específico do Astra: aplicação, fonte e procedimento conferidos para a variante. Princípio de oficina: comportamento geral sem atribuir especificação ao modelo. Simulação: balanceamento, desgaste acelerado, projeto conceitual ou resposta simplificada.', inspecao: 'Neste protótipo, nenhuma ficha está marcada como específica do Astra: faltam o manual de reparação e os esquemas completos do exemplar de 1995.', decisao: '—', registro: '—' }, steps: [] },
  { id: 'F-PINO', title: 'Pinagem de conectores', system: 'Fundamentos', fund: true, label: 'principio', symptoms: ['pinagem', 'pino', 'pino da central', 'cor do fio', 'diagrama'], fields: { aplicacao: 'Conceito genérico identificado.', problema: 'Sem fonte confirmada, o guia não mostra pinagem presumida nem substitui lacunas por diagramas de outro ano. Use a aula de princípio em bancada.', inspecao: 'A cor ajuda a localizar, mas nunca identifica sozinha. Confirme pelo conector visto do lado certo.', decisao: 'Pinagem do Astra 1995: sem fonte confirmada nesta versão.', registro: '—' }, steps: [] },
];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));
const SYN = [['arranque', 'motor de partida', 'partida'], ['radiador', 'arrefecimento', 'temperatura', 'água'], ['terra', 'massa', 'aterramento', 'retorno'], ['farol', 'iluminação', 'lâmpada', 'facho'], ['bateria', 'acumulador', 'carga'], ['pneu', 'roda', 'sulco', 'rodagem'], ['porta', 'fechadura', 'dobradiça', 'trava'], ['pintura', 'verniz', 'risco', 'funilaria'], ['óleo', 'lubrificação', 'vareta']];
export function search(q) {
  const n = norm(q).trim(); if (!n) return [];
  const terms = new Set([n]);
  for (const g of SYN) if (g.some((w) => n.includes(norm(w)))) g.forEach((w) => terms.add(norm(w)));
  const scored = CARDS.map((c) => {
    const hay = norm([c.title, c.system, ...(c.symptoms || []), ...Object.values(c.fields || {})].join(' '));
    let s = 0; for (const t of terms) { if (norm(c.title).includes(t)) s += 5; if ((c.symptoms || []).some((x) => norm(x).includes(t))) s += 4; if (hay.includes(t)) s += 1; }
    return { c, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return scored.map((x) => x.c);
}
export function guideFor(path) {
  const top = path.split('/')[0];
  if (top === 'door_FL' || top === 'door_FR' || top === 'door_RL' || top === 'door_RR') {
    const d = Object.values(G.state.defects).find((x) => x.slot.startsWith(top) && !x.resolved);
    if (d && ['scratch', 'dent', 'faded'].includes(d.type)) return CARD.F01;
    return CARD.C01;
  }
  if (top === 'battery') return CARD.M01;
  if (top.startsWith('wheel_')) { const d = Object.values(G.state.defects).find((x) => x.slot.startsWith(top) && !x.resolved && x.type === 'toe'); return d ? CARD.GEO : CARD.R01; }
  if (top.startsWith('headlight_')) return CARD.F02;
  if (top === 'radiator') return CARD.A01;
  if (top === 'engine') return CARD.L01;
  if (['hood', 'bumper_F', 'bumper_R', 'fender_L', 'fender_R', 'quarter_L', 'quarter_R', 'tailgate', 'roof'].includes(top)) return CARD.F01;
  return null;
}
export function currentStep(card) {
  if (!card.steps?.length) return -1;
  for (let i = 0; i < card.steps.length; i++) { try { if (!card.steps[i].done()) return i; } catch (e) { return i; } }
  return -1;
}
