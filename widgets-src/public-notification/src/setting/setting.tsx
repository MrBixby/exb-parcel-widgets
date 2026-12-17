import { React } from 'jimu-core'
import type { AllWidgetSettingProps } from 'jimu-for-builder'
import { SettingSection } from 'jimu-ui/advanced/setting-components'
import { useParcelLayer } from '../../../shared/fields'
import { AddressSection, NumberSetting, SourceSection, TextSetting, UnitSetting } from '../../../shared/setting-parts'

const Setting = (props: AllWidgetSettingProps<any>): React.ReactElement => {
  const { id, config, onSettingChange } = props
  const { layer, error } = useParcelLayer(props.useDataSources)
  const save = (next: any): void => { onSettingChange({ id, config: next }) }
  const set = (key: string, value: unknown): void => { save(config.set(key, value)) }
  return (
    <div className='public-notification-setting'>
      <SourceSection props={props} error={error} />
      {layer && <AddressSection value={config.addressFields} fields={layer.fields}
        onPick={(key, name) => { save(config.setIn(['addressFields', key], name)) }} />}
      <SettingSection title='Options'>
        <TextSetting label='Search box hint' value={config.searchPlaceholder} onSave={v => { set('searchPlaceholder', v) }} />
        <TextSetting label='Name on resident labels' value={config.residentName} onSave={v => { set('residentName', v) }} />
        <TextSetting label='Property state when blank' value={config.siteDefaultState} onSave={v => { set('siteDefaultState', v) }} />
        <NumberSetting label='Starting distance' value={config.defaultDistance} onSave={v => { set('defaultDistance', v) }} />
        <UnitSetting value={config.defaultUnit} onSave={v => { set('defaultUnit', v) }} />
        <NumberSetting label='Most parcels allowed' min={1} value={config.maxParcels} onSave={v => { set('maxParcels', v) }} />
      </SettingSection>
    </div>
  )
}

export default Setting
