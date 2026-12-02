# Glúten Zero — arquitetura do produto

## Aplicação
- React + TypeScript + Vite, web responsiva e instalável (PWA).
- Supabase Auth: identidade única por conta, e-mail/senha inicialmente.
- Supabase Postgres: catálogo partilhado + dados privados por usuário.
- RLS em todas as tabelas expostas. Nunca colocar service-role/secret key no frontend.
- Geolocalização do navegador é uma etapa obrigatória antes do cadastro. O ponto exato permanece em memória no browser e é enviado somente à consulta de proximidade. O perfil armazena coordenadas aproximadas arredondadas a 2 casas, precisão aproximada de 1 km, para definir região padrão.

## Limites de privacidade
- Perfil, favoritos e sugestões são isolados por `auth.uid()`.
- Catálogo, lojas e preços são dados compartilhados, acessíveis somente a usuários autenticados.
- Consulta próxima usa função SQL `get_nearby_prices` com `SECURITY INVOKER`, sem persistir o ponto exato.
- O app não grava coordenadas completas nem disponibiliza localização individual a outros usuários.

## Fontes
- Open Food Facts: catálogo e dados de embalagem.
- Open Prices: observações de preço e lojas.
- Adaptadores futuros: feeds oficiais/contratados de redes varejistas e submissões comunitárias moderadas.

## Regra para preço
- Mostrar preço com fonte, loja, data/hora, tipo de preço e condições.
- Faixa/média somente com amostras comparáveis e recentes. Mostrar contagem e período; abaixo do limiar, não mostrar estimativa.
- Preço promocional com condição (clube, app, quantidade, pagamento) deve carregar a condição junto ao valor.

## Regra de glúten
- `unknown`, `label_claim_found`, `manufacturer_confirmed`, `needs_review` são estados de evidência, não selo de segurança.
- Nenhuma inferência positiva automática. Conflito/ingrediente suspeito sempre exige revisão da embalagem/fabricante.

## Fluxo
1. Tela de consentimento e permissão de localização.
2. Cadastro/login Supabase Auth.
3. Criação de perfil próprio com consentimento e localidade aproximada.
4. Pesquisa do catálogo aberto e preços locais.
5. Favoritos e submissões associados ao usuário.
6. Moderação e ingestão periódica de feeds autorizados.
