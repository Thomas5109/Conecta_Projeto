flowchart TD
    %% Estilos visuais
    classDef mobile fill:#00d8ff,stroke:#005f73,stroke-width:2px,color:#000
    classDef module fill:#2d333b,stroke:#444c56,stroke-width:2px,color:#fff
    classDef infra fill:#22272e,stroke:#444c56,stroke-width:2px,color:#fff
    classDef db fill:#336791,stroke:#234a66,stroke-width:2px,color:#fff

    %% Atores e Sistemas Externos
    subgraph Mobile_App [App React Native - Offline-First]
        WDB[(WatermelonDB\nSQLite Local)]:::mobile
        SyncClient([Função synchronize]):::mobile
    end

    subgraph API_Backend [API Fastify - Monorepo Backend]
        
        %% Módulo de Medições
        subgraph Modulo_Measurements [src/modules/measurements]
            Routes(eventoMedicao.sync.routes.ts):::module
            Controller(eventoMedicao.sync.controller.ts):::module
            Service(EventoMedicao.service.ts):::module
            Repo(eventoMedicao.repository.ts):::module
        end

        %% Camada de Infraestrutura
        subgraph Infra_Database [src/infrastructure/database]
            PrismaConfig(Prisma.database.ts):::infra
            PgPool(pool.ts):::infra
        end
    end

    %% Banco de Dados
    subgraph PostgreSQL_Docker [Banco de Dados Central]
        DB[(projeto_saude\nSQL Nativo)]:::db
    end

    %% Fluxo de Dados (PULL / PUSH)
    WDB <-->|Lê/Escreve localmente| SyncClient
    SyncClient -->|1. GET /sync\n2. POST /sync| Routes
    
    Routes -->|Delega Req/Rep| Controller
    Controller -->|Validação Zod +\nExtração id_cliente| Service
    
    Service -->|Regras de Negócio:\nValidação HL7 FHIR,\nLOINC e UCUM| Repo
    
    Repo -->|Transações\nPrisma.$transaction| PrismaConfig
    PrismaConfig -->|Injeção de Adapter| PgPool
    
    PgPool -->|Conexão TCP| DB

    %% Notas explicativas
    note1>O Controller bloqueia \npayloads mal formados] -.-> Controller
    note2>O Service protege a \nintegridade clínica] -.-> Service
    note3>O Repository abstrai \no SQL] -.-> Repo