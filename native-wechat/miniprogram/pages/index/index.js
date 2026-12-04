const distanceOptions = ['5 公里', '10 公里', '半马（21.0975 公里）', '全马（42.195 公里）', '自定义'];
const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));
const clock = value => value.map(n => String(n).padStart(2, '0')).join(':');

Page({
  data: {
    distanceOptions,
    distanceIndex: 3,
    customDistance: '',
    timeRanges: [range(24), range(60), range(60)],
    targetValue: [4, 13, 10],
    targetPickerValue: [4, 13, 10],
    startValue: [8, 0, 0],
    startPickerValue: [8, 0, 0],
    targetText: '04:13:10',
    startText: '08:00:00',
    echo: '',
    sampleRows: Array.from({ length: 43 }, (_, i) => i === 42 ? '42.195' : String(i + 1))
  },
  onLoad() { this.updateEcho(); },
  onDistanceChange(event) {
    this.setData({ distanceIndex: Number(event.detail.value) });
    this.updateEcho();
  },
  onCustomInput(event) {
    this.setData({ customDistance: event.detail.value });
    this.updateEcho();
  },
  onPickerOpen(event) {
    const kind = event.currentTarget.dataset.kind;
    this.setData({ [`${kind}PickerValue`]: this.data[`${kind}Value`].slice() });
  },
  onTimeColumnChange(event) {
    const kind = event.currentTarget.dataset.kind;
    const value = this.data[`${kind}PickerValue`].slice();
    value[event.detail.column] = event.detail.value;
    this.setData({ [`${kind}PickerValue`]: value });
  },
  onTimeChange(event) {
    const kind = event.currentTarget.dataset.kind;
    const value = event.detail.value.map(Number);
    this.setData({ [`${kind}Value`]: value, [`${kind}PickerValue`]: value.slice(), [`${kind}Text`]: clock(value) });
    this.updateEcho();
  },
  onTimeCancel(event) { this.onPickerOpen(event); },
  dismissKeyboard() { wx.hideKeyboard(); },
  updateEcho() {
    const distance = this.data.distanceIndex === 4 ? `自定义 ${this.data.customDistance} 公里` : distanceOptions[this.data.distanceIndex];
    this.setData({ echo: `${distance}；目标 ${this.data.targetText}；开始 ${this.data.startText}` });
  }
});
