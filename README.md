# Médico Blindado — Guia de Ouro

Plataforma educacional para plantão de emergência, prescrição segura, calculadoras clínicas e Atenção Primária (UBS), com interface **iOS 27 Liquid Glass** (claro e escuro), busca global instantânea (`Ctrl+K`) e arquitetura modular pronta para expansão e assinaturas.

## Áreas do aplicativo
- **Treino de casos:** 132 casos clínicos (64 adulto, 37 idoso, 16 pediatria, 8 gestante e 7 puérpera) em carregamento modular sob demanda com paginação, entrevista interativa (com ditado por voz), exame físico, exames com imagens clínicas licenciadas, diagnóstico, conduta e correção comentada.
- **Fluxos e doses:** 132 fluxos com linha do tempo, cálculo automático de doses por peso em tempo real e conversor de bomba de infusão (`µg/kg/min → mL/h`).
- **Prescrições por síndrome:** 132 fichas estruturadas em ordens sequenciais (primeiros minutos, suporte, rotina/resgate, exceções, reavaliação e fontes) prontas para impressão.
- **Medicamentos e calculadoras:** 19 drogas padronizadas em BIC com calculadora completa (12 unidades, conversão reversa e titulação), bulário pesquisável, 32 doses pediátricas por peso + Holliday-Segar automático e 9 escores clínicos (Glasgow/GCS-P, qSOFA, SOFA, CURB-65, Wells, PERC, HEART, Sódio/Adrogué–Madias e Child-Pugh).
- **Atenção Primária (UBS):** 37 protocolos práticos de UBS/ESF (Crônicas/Metabólicas, Mulher e Pré-Natal, Criança e Puericultura, Infectologia e ISTs, Saúde Mental e Demanda Espontânea/Idoso) com prescrição padrão SUS/RENAME, metas e critérios de encaminhamento.
- **Áreas e prontuário:** definição rápida das áreas Amarela, Verde e Azul, 31 doenças mais comuns do dia a dia da UPA/PS e seção de prontuário abaixo com modelos copiáveis e fontes CFM/MS.
- **Busca Global (Lupa):** pesquisa instantânea em todo o conteúdo do aplicativo pelo botão **Buscar** ou atalho `Ctrl+K` / `/`.
- **Login e Assinatura PRO:** frontend e backend serverless prontos para **Vercel + Supabase + Mercado Pago (Pix e Cartão)** — veja [`SETUP_MONETIZACAO.md`](SETUP_MONETIZACAO.md).

> **Aviso:** material estritamente educacional com casos fictícios. Não validado para prescrição à beira-leito. Confira doses e condutas no protocolo institucional e na bula.
