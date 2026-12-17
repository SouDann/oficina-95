# Oficina 95

Jogo de oficina e rodovia no navegador, construído a partir do *Documento de Design de Jogo — Oficina 95, v1.0*.
Um único Astra GLS 2.0 MPFI 1995: localizar o defeito, escolher a ferramenta, fazer o reparo, provar que funcionou
e descobrir na rodovia até onde vai o carro que você montou.

## Como jogar

Abra `dist/index.html` num navegador (Chrome, Edge, Firefox ou Safari), no computador ou no celular.
Tudo está num único arquivo: não precisa de servidor nem de internet (as fontes do Google são opcionais).

**Tutorial passo a passo**
- Ao começar um jogo novo, o tutorial vem ligado: um instrutor diz o que fazer agora e um contorno âmbar
  ("clique aqui" / "toque aqui") marca o botão, a ferramenta ou o ponto do carro. O passo avança sozinho
  quando a ação acontece, e "Levar até lá" leva a câmera até a peça certa.
- Lições: Primeiros passos, Bateria (só dá um clique), Porta que não trava, Pneu gasto e Primeira saída à rodovia.
- O botão "? Tutorial" no alto (ou Pausa › Tutorial) abre a lista de lições. Dá para minimizar o instrutor,
  pular um passo e continuar depois: o progresso fica na partida.

**Oficina**
- Clique numa peça do carro (ou numa linha de pendência) para levar a câmera até ela.
- Arraste para orbitar, roda do mouse aproxima, duplo clique centraliza, `Esc` recua um nível ou pausa.
- `T` ferramentas · `L` loja · `G` guia · `F` centraliza a peça. As teclas podem ser trocadas em Configurações.
- Gestos de fixador: arraste em arco no dial (ou `←`/`→`); `Enter` faz o giro contínuo depois de vencer a resistência.
- O botão em destaque no rodapé executa a ação selecionada.

**Rodovia**
- Setas (ou WASD) aceleram, freiam e esterçam. Câmbio assistido por padrão; no manual, `Q` reduz e `E` sobe.
- `C` alterna perseguição e painel. `Esc` pausa: retomar, consultar o estado, voltar à oficina, salvar e sair.

**Celular e tablet**
- Toque numa peça para selecioná-la; arraste com um dedo para girar a câmera e use dois dedos (pinça) para aproximar.
- O painel da peça fica embaixo e pode ser recolhido; "‹ Voltar" na faixa superior faz o papel do `Esc`.
- Na rodovia aparecem botões de toque: ◀ ▶ para virar, FREIO e ACELERAR (dá para segurar mais de um ao mesmo
  tempo), CÂMERA e, no câmbio manual, − e +. Funciona em pé e deitado; deitado dá mais visão da pista.
- Os botões aparecem sozinhos em telas de toque; em Configurações › Condução dá para forçar "Sempre" ou "Nunca".

## O que está no jogo

- Abertura com carregamento real, menu sobre a oficina, três espaços locais, configurações (vídeo, áudio, câmera,
  oficina, condução, acessibilidade, teclas e dados com exportar/importar), créditos e pausa.
- Oficina 3D pixelada com estações (baia, bancada, estação de pneus, cabine branca, eletrônica, notebook e
  abastecimento), câmera orbital por estação e marcadores numerados por fixador.
- Vínculos com estados (preso, na bandeja, danificado, assentado sem conferência, conferido), ferramenta certa,
  ponta que não assenta, torquímetro, travas primária e secundária, parafuso oculto, suporte de porta, elevador com
  pontos aprovados e bloqueios de segurança.
- Casos da primeira sessão: porta C01 (troca, transferência na bancada, regulagem em 4 pontos), bateria M01
  (multímetro operável, testador de capacidade, ordem dos polos) e pneu R01 (sulco, estrela, estação, balanceamento,
  ensaio de rolagem). Opcionais: capô desbotado, para-choque riscado e lente opaca.
- Economia do GDD: base B na instalação, bônus `4,5 × B × Q ÷ 100` no teste, repetição paga só a melhora,
  colisão com base pela metade e recuperação limitada aos insumos, revisão a cada 5 km, apoio "Recuperar mobilidade".
- Rodovia de três faixas gerada à frente (retas, curvas, viadutos, serra), trânsito com seta antes de mudar de
  faixa, dificuldade por distância, desgaste pelas taxas do GDD em passo fixo, batidas por região com peças que se
  soltam, guincho de sete segundos, laudo antes/depois com divisória arrastável e a foto do portão.
- Guia de Manutenção (sintoma, peça, sistema e fundamentos, com sinônimos e etiquetas de origem), prática E01 de queda
  de tensão com causas que mudam, caderno do proprietário e Arquivo do Astra.
- Preparação: 108 itens com compatibilidade, projetos, orçamento (turbo de resposta rápida: 35 itens, 3.622 Cr),
  instalação paga em parcelas, dinamômetro (P01) e notebook de mapas (P02).

Os valores de torque, limites e índices são de simulação, como pede o GDD (seção 44): o jogo não é manual de oficina.

## Desenvolvimento

```bash
npm install
npm run build        # gera dist/index.html (minificado)
node build.mjs --dev # sem minificação, para depurar
```

Código em `src/`: `gfx/` (texturas, Astra, oficina), `workshop/` (lógica, painel, gestos, multímetro, estações,
prática), `highway/` (pista, trânsito, física, danos, viagem), `prep/` (catálogo e preparação), `screens/` (menu,
guia, loja, camadas) e `data/` (peças, ferramentas, catálogo, guia).
