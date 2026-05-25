import Header from './components/layout/Header.js';
import Overview  from './tabs/Overview.js';
import Classes   from './tabs/Classes.js';
import Cards     from './tabs/Cards.js';
import Blessings from './tabs/Blessings.js';
import RunLog    from './tabs/RunLog.js';
import Battles   from './tabs/Battles.js';
import { useStore } from './store.js';

const TABS = ['Overview', 'Classes', 'Cards', 'Blessings', 'Run Log', 'Battles'] as const;
type TabName = (typeof TABS)[number];

const TAB_COMPONENTS: Record<TabName, React.ComponentType> = {
  Overview,
  Classes,
  Cards,
  Blessings,
  'Run Log': RunLog,
  Battles,
};

export default function App() {
  const { activeTab, setActiveTab } = useStore();
  const ActiveTab = TAB_COMPONENTS[activeTab as TabName] ?? Overview;

  return (
    <div className="app">
      <Header />
      <nav className="tabs">
        {TABS.map((tab) => (
          <button
            key={tab}
            className={`tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>
      <main style={{ flex: 1 }}>
        <ActiveTab />
      </main>
    </div>
  );
}
