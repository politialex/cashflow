import React, { useState, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  MantineProvider,
  Badge,
  Group,
  Stack,
  Text,
  Title,
  TextInput,
  NumberInput,
  Select,
  Switch,
  Tabs,
  Modal,
  Accordion,
  Table,
  Divider,
} from "@mantine/core";
import { MonthPickerInput } from "@mantine/dates";
import { useReducedMotion } from "@mantine/hooks";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "./ui/tokens.css";
import "./ui/styles.css";
import TokenEditor from "./ui/TokenEditor.jsx";
import {
  theme,
  UiButton,
  IconButton,
  Surface,
  MoneyValue,
  FinanceCard,
  ContextEditor,
  EmptyState,
} from "./ui/index.js";
import SpringCheck from "./app/effects/SpringCheck";
import StatusMark from "./app/effects/StatusMark";
import WarmTooltip, { WarmTooltipGroup } from "./app/effects/WarmTooltip";
import { ReducedMotion, PrivacyMode } from "./ui/preferences";
const statuses = {
  pending: "In attesa",
  running: "In corso",
  done: "Salvato",
  failed: "Errore",
};
const colors = [
  "canvas",
  "surface",
  "surface-elevated",
  "border-strong",
  "text",
  "text-secondary",
  "interactive",
  "positive",
  "negative",
  "warning",
  "attention",
  "deposit",
  "connection",
];
function Catalog() {
  const [mode, setMode] = useState("dark");
  const [privacy, setPrivacy] = useState(false);
  const [selected, setSelected] = useState("bank");
  const [amount, setAmount] = useState(1200);
  const [period, setPeriod] = useState(null);
  const [modal, setModal] = useState(false);
  const [status, setStatus] = useState("pending");
  const [tab, setTab] = useState("base");
  const [forced, setForced] = useState(false);
  const systemReduced = useReducedMotion();
  const reduced = Boolean(systemReduced || forced);
  useLayoutEffect(() => {
    document.documentElement.dataset.cfTheme = mode;
    document.documentElement.dataset.reducedMotion = String(reduced);
  }, [mode, reduced]);
  return (
    <PrivacyMode.Provider value={privacy}>
      <ReducedMotion.Provider value={reduced}>
        <MantineProvider
          theme={theme}
          forceColorScheme={mode === "light" ? "light" : "dark"}
        >
          <main className="cf-lab">
            <Stack gap="lg">
              <Group justify="space-between" align="flex-start">
                <Stack gap={4}>
                  <Text size="xs" c="dimmed" fw={700}>
                    Cashflow
                  </Text>
                  <Title order={1}>Component Playground</Title>
                  <Text c="dimmed" size="sm">
                    Catalogo di componenti, stati e interazioni. Dati
                    dimostrativi.
                  </Text>
                </Stack>
                <Select
                  label="Tema"
                  data={[
                    { value: "dark", label: "Scuro" },
                    { value: "light", label: "Chiaro" },
                    { value: "contrast", label: "Alto contrasto" },
                  ]}
                  value={mode}
                  onChange={(v) => v && setMode(v)}
                  allowDeselect={false}
                />
              </Group>
              <Divider label="Fondamenti" />
              <TokenEditor mode={mode} />
              <Surface>
                <Group gap="md">
                  {colors.map((c) => (
                    <Group key={c} gap={8}>
                      <span
                        className="cf-swatch"
                        style={{ background: "var(--cf-" + c + ")" }}
                      />
                      <Text size="xs">{c}</Text>
                    </Group>
                  ))}
                </Group>
                <Text mt="md" size="sm">
                  Noto Sans · Noto Sans Mono · Spazi 4/8/12/16/24/32 · Radius
                  4/8/12/16/full · Motion 120/180/240 ms
                </Text>
                <Switch
                  label="Riduci movimento"
                  checked={forced}
                  onChange={(e) => setForced(e.currentTarget.checked)}
                />
                <Text size="xs" c="dimmed">
                  Movimento ridotto: {reduced ? "attivo" : "non attivo"}
                </Text>
              </Surface>
              <Divider label="Componenti" />
              <div className="cf-lab-grid">
                <Surface>
                  <Stack gap="sm">
                    <Title order={2}>Azioni</Title>
                    <WarmTooltipGroup>
                      <Group>
                        <WarmTooltip content="Aumenta il valore dimostrativo">
                          <UiButton
                            variant="filled"
                            onClick={() =>
                              setAmount((a) =>
                                typeof a === "number" ? a + 100 : 100,
                              )
                            }
                          >
                            {privacy ? "Incrementa" : "+ 100 €"}
                          </UiButton>
                        </WarmTooltip>
                        <WarmTooltip content="Mostra la conferma">
                          <UiButton onClick={() => setModal(true)}>
                            Apri dialogo
                          </UiButton>
                        </WarmTooltip>
                        <UiButton disabled>Disabilitato</UiButton>
                        <IconButton
                          label="Aggiungi importo"
                          onClick={() =>
                            setAmount((a) =>
                              typeof a === "number" ? a + 100 : 100,
                            )
                          }
                        >
                          +
                        </IconButton>
                      </Group>
                    </WarmTooltipGroup>
                    <SpringCheck label="Conferma scenario" />
                    <Switch
                      label="Nascondi importi"
                      checked={privacy}
                      onChange={(e) => setPrivacy(e.currentTarget.checked)}
                    />
                    <Group>
                      <StatusMark status={status} label={statuses[status]} />
                      <Select
                        aria-label="Stato salvataggio"
                        data={Object.entries(statuses).map(
                          ([value, label]) => ({ value, label }),
                        )}
                        value={status}
                        onChange={(v) => v && setStatus(v)}
                        allowDeselect={false}
                      />
                    </Group>
                  </Stack>
                </Surface>
                <Surface>
                  <Stack gap="sm">
                    <Title order={2}>Editor</Title>
                    <TextInput
                      label="Nome"
                      placeholder="Nome elemento"
                      defaultValue="Conto principale"
                    />
                    {privacy ? (
                      <Text size="sm">Importo nascosto</Text>
                    ) : (
                      <NumberInput
                        label="Importo in EUR"
                        value={amount}
                        onChange={setAmount}
                        decimalScale={2}
                        decimalSeparator=","
                        suffix=" €"
                      />
                    )}
                    <Select
                      label="Frequenza"
                      data={["Mensile", "Annuale", "Una tantum"]}
                      defaultValue="Mensile"
                    />
                    <MonthPickerInput
                      label="Mese simulazione"
                      placeholder="Seleziona mese"
                      value={period}
                      onChange={setPeriod}
                      clearable
                    />
                  </Stack>
                </Surface>
                <Surface>
                  <Stack gap="sm">
                    <Title order={2}>Navigazione</Title>
                    <Tabs value={tab} onChange={(v) => v && setTab(v)}>
                      <Tabs.List>
                        <Tabs.Tab value="base">Base</Tabs.Tab>
                        <Tabs.Tab value="alt">Alternativo</Tabs.Tab>
                      </Tabs.List>
                      <Tabs.Panel value="base" pt="sm">
                        <Text size="sm">Scenario base</Text>
                      </Tabs.Panel>
                      <Tabs.Panel value="alt" pt="sm">
                        <Text size="sm">Scenario alternativo</Text>
                      </Tabs.Panel>
                    </Tabs>
                    <Accordion>
                      <Accordion.Item value="account">
                        <Accordion.Control>Conto principale</Accordion.Control>
                        <Accordion.Panel>
                          Entrate e uscite collegate
                        </Accordion.Panel>
                      </Accordion.Item>
                    </Accordion>
                    <ContextEditor label="Editor contestuale">
                      <Text size="sm">Etichetta dimostrativa.</Text>
                      <TextInput
                        label="Etichetta"
                        placeholder="Modifica nome"
                      />
                    </ContextEditor>
                  </Stack>
                </Surface>
                <Surface>
                  <Stack gap="sm">
                    <Title order={2}>Feedback</Title>
                    <EmptyState
                      title="Nessun movimento"
                      description="Aggiungi un elemento per iniziare."
                      action={
                        <UiButton onClick={() => setModal(true)}>
                          Aggiungi
                        </UiButton>
                      }
                    />
                    <Group>
                      <Badge variant="outline">Scenario base</Badge>
                      <StatusMark status="failed" label="Errore" />
                    </Group>
                  </Stack>
                </Surface>
              </div>
              <Divider label="Componenti Cashflow" />
              <Surface>
                <Stack gap="md">
                  <Title order={2}>Nodi e valori</Title>
                  <div className="cf-board-demo">
                    <div className="cf-node-grid">
                      {[
                        {
                          id: "bank",
                          name: "Conto principale",
                          value: typeof amount === "number" ? amount : NaN,
                        },
                        { id: "source", name: "Stipendio", value: 1800 },
                        { id: "expense", name: "Affitto", value: -650 },
                        { id: "deposit", name: "Deposito", value: 2400 },
                      ].map((n, index) => (
                        <React.Fragment key={n.id}>
                          {index === 1 && (
                            <svg
                              className="cf-edge-demo"
                              width="120"
                              height="32"
                              viewBox="0 0 120 32"
                              role="img"
                              aria-label="Connessione con due porte"
                            >
                              <path d="M8 22 Q60 0 112 22" fill="none" />
                              <circle cx="8" cy="22" r="4" />
                              <circle cx="112" cy="22" r="4" />
                            </svg>
                          )}
                          <FinanceCard
                            name={n.name}
                            kind={n.id}
                            value={n.value}
                            selected={selected === n.id}
                            onSelect={() => setSelected(n.id)}
                          />
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                  <Table>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Movimento</Table.Th>
                        <Table.Th>Valore</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      <Table.Tr>
                        <Table.Td>Conto principale</Table.Td>
                        <Table.Td>
                          <MoneyValue
                            value={typeof amount === "number" ? amount : NaN}
                            animate
                          />
                        </Table.Td>
                      </Table.Tr>
                      <Table.Tr>
                        <Table.Td>Affitto</Table.Td>
                        <Table.Td>
                          <MoneyValue value={-650} />
                        </Table.Td>
                      </Table.Tr>
                    </Table.Tbody>
                  </Table>
                  <Text size="xs" c="dimmed">
                    Le card sono dimostrative, non un canvas finanziario
                    funzionante.
                  </Text>
                </Stack>
              </Surface>
            </Stack>
            <Modal
              opened={modal}
              onClose={() => setModal(false)}
              title="Conferma operazione"
              transitionProps={{ duration: reduced ? 0 : 180 }}
            >
              <Stack>
                <Text size="sm">
                  Dialogo dimostrativo. Nessun dato sarà modificato.
                </Text>
                <Group justify="flex-end">
                  <UiButton onClick={() => setModal(false)}>Annulla</UiButton>
                  <UiButton variant="filled" onClick={() => setModal(false)}>
                    Conferma
                  </UiButton>
                </Group>
              </Stack>
            </Modal>
          </main>
        </MantineProvider>
      </ReducedMotion.Provider>
    </PrivacyMode.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Catalog />
  </React.StrictMode>,
);
