import { React } from 'jimu-core'
import type { AllWidgetSettingProps } from 'jimu-for-builder'
import { SettingRow, SettingSection } from 'jimu-ui/advanced/setting-components'
import { Button, Checkbox, Label, Option, TextArea, TextInput } from 'jimu-ui'
import { Dropdown } from '../../../shared/dropdown'
import { useParcelLayer } from '../../../shared/fields'
import { AddressSection, FieldPick, NumberSetting, SourceSection, TextSetting, UnitSetting } from '../../../shared/setting-parts'
import { DEFAULT_LOGO_WIDTH, DEFAULT_STATS_LABEL, FORMATS, isAddress, LABEL_CONTENTS, MAX_TOTALS, type ReportField } from '../config'
import { DEFAULT_STATS_FIELDS, STATS_FIELD_INFO, type StatsFields } from '../runtime/stats'

const checkRow = { display: 'flex', gap: 6, alignItems: 'center', margin: 0 }

const Setting = (props: AllWidgetSettingProps<any>): React.ReactElement => {
  const { id, config, onSettingChange } = props
  const { layer, error } = useParcelLayer(props.useDataSources)
  const save = (next: any): void => { onSettingChange({ id, config: next }) }
  const set = (key: string, value: unknown): void => { save(config.set(key, value)) }
  const fields: ReportField[] = config.fields.asMutable ? config.fields.asMutable({ deep: true }) : config.fields

  const statsFields: StatsFields = { ...DEFAULT_STATS_FIELDS, ...(config.statsFields?.asMutable ? config.statsFields.asMutable() : config.statsFields) }
  const change = (i: number, part: Partial<ReportField>): void => { set('fields', fields.map((f, n) => n === i ? { ...f, ...part } : f)) }
  const move = (i: number, by: number): void => {
    const next = [...fields]
    next.splice(i + by, 0, next.splice(i, 1)[0])
    set('fields', next)
  }

  return (
    <div className='parcel-report-setting'>
      <SourceSection props={props} error={error} />
      {layer && <AddressSection value={config.addressFields} fields={layer.fields}
        onPick={(key, name) => { save(config.setIn(['addressFields', key], name)) }} />}
      {layer && <SettingSection title='Report contents'>
        <p style={{ fontSize: 12 }}>Printed two to a row, left then right, in this order. The summary has room for {MAX_TOTALS} totals.</p>
        {fields.map((f, i) => <fieldset key={i} aria-label={`Report item ${i + 1}`}
          style={{ border: '1px solid rgba(128,128,128,.5)', padding: 8, margin: '0 0 8px', display: 'grid', gap: 6 }}>
          <TextInput key={f.label} aria-label='Printed label' defaultValue={f.label} onAcceptValue={v => { if (v !== f.label) change(i, { label: v }) }} />
          <Dropdown label='Format' value={f.format} onChange={e => { change(i, { format: e.target.value }) }}>
            {FORMATS.map(([value, label]) => <Option key={value} value={value}>{label}</Option>)}
          </Dropdown>
          {!isAddress(f.format) && <FieldPick label='Field' value={f.name} fields={layer.fields} onPick={name => { change(i, { name }) }} />}
          <Label check style={checkRow}>
            <Checkbox checked={f.extra} onChange={e => { change(i, { extra: e.target.checked }) }} /> Only with extra details
          </Label>
          {(f.format === 'money' || f.format === 'acres') && <Label check style={checkRow}>
            <Checkbox checked={!!f.total} disabled={!f.total && fields.filter(o => o.total).length >= MAX_TOTALS}
              onChange={e => { change(i, { total: e.target.checked }) }} /> Add up in the summary
          </Label>}
          <div style={{ display: 'flex', gap: 4 }}>
            <Button size='sm' disabled={i === 0} aria-label={`Move ${f.label} up`} onClick={() => { move(i, -1) }}>Up</Button>
            <Button size='sm' disabled={i === fields.length - 1} aria-label={`Move ${f.label} down`} onClick={() => { move(i, 1) }}>Down</Button>
            <Button size='sm' aria-label={`Remove ${f.label}`} onClick={() => { set('fields', fields.filter((_, n) => n !== i)) }}>Remove</Button>
          </div>
        </fieldset>)}
        <Button className='w-100' onClick={() => { set('fields', [...fields, { name: '', label: 'New field', format: 'text', extra: false }]) }}>Add field</Button>
      </SettingSection>}
      <SettingSection title='Report'>
        <TextSetting label='Title' value={config.title} onSave={v => { set('title', v) }} />
        <NumberSetting label='Tax year, for {year} and {prior} in labels' value={config.taxYear} onSave={v => { set('taxYear', v) }} />
        <TextSetting label='Logo image address (blank for built-in)' value={config.logoUrl} onSave={v => { set('logoUrl', v.trim()) }} />
        <NumberSetting label='Logo width on the page (inches, up to 2.45)' value={config.logoWidth ?? DEFAULT_LOGO_WIDTH} onSave={v => { set('logoWidth', v) }} />
        <TextSetting label='Property state when blank' value={config.siteDefaultState} onSave={v => { set('siteDefaultState', v) }} />
        <SettingRow flow='wrap' label='Disclaimer'>
          <TextArea key={config.disclaimer} className='w-100' aria-label='Disclaimer' height={120} defaultValue={config.disclaimer}
            onAcceptValue={v => { if (v !== config.disclaimer) set('disclaimer', v) }} />
        </SettingRow>
      </SettingSection>
      <SettingSection title='Options'>
        <TextSetting label='Extra details checkbox text' value={config.extraLabel} onSave={v => { set('extraLabel', v) }} />
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={config.extraOn} onChange={e => { set('extraOn', e.target.checked) }} /> Extra details on at start</Label></SettingRow>
        <TextSetting label='Summary checkbox text' value={config.summaryLabel} onSave={v => { set('summaryLabel', v) }} />
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={config.summaryOn} onChange={e => { set('summaryOn', e.target.checked) }} /> Summary on at start</Label></SettingRow>
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={config.currentViewOn} onChange={e => { set('currentViewOn', e.target.checked) }} /> Current map view on at start</Label></SettingRow>
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={config.legendOn !== false} onChange={e => { set('legendOn', e.target.checked) }} /> Legend on at start</Label></SettingRow>
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={config.labelsOn !== false} onChange={e => { set('labelsOn', e.target.checked) }} /> Parcel labels on at start</Label></SettingRow>
        <SettingRow flow='wrap' label='Parcel label text'>
          <Dropdown label='Parcel label text' value={config.labelContent ?? 'number'} onChange={e => { set('labelContent', e.target.value) }}>
            {LABEL_CONTENTS.map(([value, label]) => <Option key={value} value={value}>{label}</Option>)}
          </Dropdown>
        </SettingRow>
        <TextSetting label='Search box hint' value={config.searchPlaceholder} onSave={v => { set('searchPlaceholder', v) }} />
        <NumberSetting label='Starting distance' value={config.defaultDistance} onSave={v => { set('defaultDistance', v) }} />
        <UnitSetting value={config.defaultUnit} onSave={v => { set('defaultUnit', v) }} />
        <NumberSetting label='Most parcels in one report' min={1} value={config.maxParcels} onSave={v => { set('maxParcels', v) }} />
      </SettingSection>
      <SettingSection title='Advanced parcel statistics'>
        <p style={{ fontSize: 12 }}>Offered when a report has more than one parcel: pages of charts and tables on property classes, exempt parcels, PRE, ownership, lot sizes, vacant land and value changes.</p>
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={config.statsOffered !== false} onChange={e => { set('statsOffered', e.target.checked) }} /> Offer the statistics pages</Label></SettingRow>
        <TextSetting label='Statistics checkbox text' value={config.statsLabel ?? DEFAULT_STATS_LABEL} onSave={v => { set('statsLabel', v) }} />
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={!!config.statsOn} onChange={e => { set('statsOn', e.target.checked) }} /> Statistics on at start</Label></SettingRow>
        {layer && <React.Fragment>
          <p style={{ fontSize: 12, marginTop: 8 }}>Fields the statistics use. Leave one as (none) to leave out what depends on it.</p>
          {STATS_FIELD_INFO.map(([key, label]) => <SettingRow key={key} flow='wrap' label={label}>
            <FieldPick label={label} optional value={statsFields[key]} fields={layer.fields}
              onPick={name => { set('statsFields', { ...statsFields, [key]: name }) }} />
          </SettingRow>)}
        </React.Fragment>}
      </SettingSection>
    </div>
  )
}

export default Setting
