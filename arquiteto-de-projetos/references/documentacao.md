# Documentação — preencher templates e gerar o PDF

Sumário: como preencher cada template de `assets/templates/` e como gerar o PDF executivo.
Use na **Fase 4**. Princípio central: **PDF = entregável executivo congelado; Markdown = fonte
viva versionada.** Os dois contam a mesma história; ao mudar a arquitetura, atualize os MDs (e
regenere o PDF).

## Preenchendo os templates

### README.md (raiz) — `README.template.md`

O cartão de visita do projeto. Meta dura: **alguém clona e roda em menos de 10 minutos.**

- Uma frase do que o projeto é e para quem.
- Stack principal (linguagem, framework, banco) — sem versões fixas que envelhecem.
- **Como rodar:** pré-requisitos, instalação, comando para subir em desenvolvimento.
- **Estrutura de pastas** do repositório (o README sempre descreve a árvore).
- Link para `docs/ARCHITECTURE.md` e para os ADRs.

### docs/ARCHITECTURE.md — `ARCHITECTURE.template.md` (arc42 enxuto)

Documento técnico vivo. Preencha apenas o que agrega; seções vazias podem ser removidas.

1. **Objetivos e requisitos** — o que o sistema faz e os 3 requisitos não-funcionais priorizados (Fase 1).
2. **Restrições** — orçamento, hospedagem, legais (LGPD), integrações obrigatórias.
3. **Contexto** — o sistema, atores e sistemas externos. **Embuta aqui o PNG do diagrama de Contexto.**
4. **Blocos de construção** — os contêineres (front, APIs, bancos, filas). **Embuta o PNG de Contêineres.**
5. **Decisões** — lista curta apontando para os ADRs em `docs/adr/`.
6. **Requisitos de qualidade** — como cada NFR priorizado é atendido.
7. **Riscos e dívidas técnicas** — o que pode dar errado e o que foi deixado para depois (das `add_note`).

### docs/adr/NNNN-titulo.md — `ADR.template.md`

Um arquivo por decisão relevante (linguagem, framework, banco, padrão, hospedagem). Numere em
sequência (`0001-`, `0002-`…), kebab-case no título. Estrutura: contexto → opções consideradas →
decisão → consequências → alternativas rejeitadas. ADRs são **imutáveis**: se uma decisão mudar,
crie um novo ADR que supera o anterior (marque o antigo como "Substituído por NNNN").

## Embutindo o PNG do diagrama

Na Fase 4, chame `export_image({ project, format: "png" })` no EscaliAI — ele devolve o caminho do
arquivo gerado (em `data/projects/<slug>/exports/`). Copie o PNG para `docs/assets/` do projeto e
referencie no `ARCHITECTURE.md`:

```markdown
![Diagrama de Contêineres](assets/conteineres.png)
```

## Gerando o PDF executivo

### Caminho principal

```
node scripts/md2pdf.mjs docs/ARCHITECTURE.md
```

O script gera `docs/Arquitetura-<Projeto>.pdf` (nome derivado do título do MD). Internamente ele
tenta `npx -y md-to-pdf` aplicando o estilo `assets/templates/pdf.css`. Se o `md-to-pdf` não
estiver disponível ou falhar (ex.: sem rede para baixar o pacote), o script cai automaticamente
para um **fallback offline**: renderiza o Markdown em HTML e imprime via navegador headless
(Microsoft Edge ou Chrome, que já existem no Windows). Você não precisa fazer nada — o script
escolhe o caminho que funcionar.

Passe um nome de saída explícito se quiser:

```
node scripts/md2pdf.mjs docs/ARCHITECTURE.md docs/Arquitetura-MeuProjeto.pdf
```

### Fallback manual (se o script falhar por completo)

- **Pandoc** (se instalado): `pandoc docs/ARCHITECTURE.md -o docs/Arquitetura.pdf`.
- **Imprimir em PDF:** abra o `ARCHITECTURE.md` renderizado (no VS Code com preview, ou no
  navegador) e use "Imprimir → Salvar como PDF".

Lembre o usuário: o PDF é um retrato congelado para apresentar/arquivar. A verdade continua nos
MDs versionados — ao evoluir a arquitetura, atualize os MDs e regenere o PDF.
