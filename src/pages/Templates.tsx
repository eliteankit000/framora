import { useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui';
import Library from './Library';
import ReferenceStudio from './ReferenceStudio';

export default function Templates() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'references' ? 'references' : 'styles';
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-line pb-3" aria-label="Template workspace sections">
        <Button size="sm" variant={tab === 'styles' ? 'primary' : 'secondary'} aria-pressed={tab === 'styles'} onClick={() => setParams({ tab: 'styles' })}>
          Animation styles
        </Button>
        <Button size="sm" variant={tab === 'references' ? 'primary' : 'secondary'} aria-pressed={tab === 'references'} onClick={() => setParams({ tab: 'references' })}>
          Reference templates
        </Button>
      </div>
      {tab === 'styles' ? <Library /> : <ReferenceStudio />}
    </div>
  );
}
