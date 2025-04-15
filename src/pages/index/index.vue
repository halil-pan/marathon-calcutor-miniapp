<template>
  <view class="wrapper">
    <text class="title">Marathon calculator</text>
    <view class="calculator">
      <view class="input-group">
        <text class="label">距离</text>
        <picker mode="selector" :range="distanceOptions" range-key="label" :value="defaultDistanceIndex" @change="onDistanceChange">
          <view class="picker">{{ selectedDistance.label || '请选择距离' }}</view>
        </picker>
        <input v-if="selectedDistance.value === 'custom'" class="input" type="number" v-model="customDistance" placeholder="输入自定义距离(公里)" />
      </view>
      <view class="input-group">
        <text class="label">目标时间</text>
        <picker mode="multiSelector" :range="timeRanges" @change="onTimeChange">
          <view class="picker">{{ targetTime || '请选择时间(HH:MM:SS)' }}</view>
        </picker>
      </view>
      <button class="btn" @tap="calculatePace">计算配速</button>
      <view class="result" v-if="pace">
        <text class="label">建议配速:</text>
        <text class="value">{{ pace }} 分钟/公里</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { useEnv, useNavigationBar, useModal, useToast } from "taro-hooks";
import { ref } from 'vue';

const distanceOptions = ref([
  { label: '5公里', value: 5 },
  { label: '10公里', value: 10 },
  { label: '半马(21.0975公里)', value: 21.0975 },
  { label: '全马(42.195公里)', value: 42.195 },
  { label: '自定义', value: 'custom' }
]);

const timeRanges = ref([
  Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0')),
  Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0')),
  Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0'))
]);
const defaultDistanceIndex = ref(3);
const selectedDistance = ref(distanceOptions.value[3]);
const customDistance = ref('');
const distance = ref(selectedDistance.value.value);
const targetTime = ref('');
const pace = ref('');

const onTimeChange = (e) => {
  const [hour, minute, second] = e.detail.value;
  targetTime.value = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}:${second.toString().padStart(2, '0')}`;
};

const onDistanceChange = (e) => {
  const index = e.detail.value;
  selectedDistance.value = distanceOptions.value[index];
  if (selectedDistance.value.value !== 'custom') {
    distance.value = selectedDistance.value.value;
  }
};

const calculatePace = () => {
  if (selectedDistance.value.value === 'custom') {
    distance.value = customDistance.value;
  }
  
  if (!selectedDistance.value.value && !customDistance.value) {
    useToast().show({
      title: '请填写距离信息',
      icon: 'none'
    });
    return;
  }
  
  if (!targetTime.value) {
    useToast().show({
      title: '请填写目标时间',
      icon: 'none'
    });
    return;
  }
  
  const [hours, minutes, seconds] = targetTime.value.split(':').map(Number);
  const totalMinutes = hours * 60 + minutes + seconds/60;
  pace.value = (totalMinutes / distance.value).toFixed(2);
};
</script>

<style>
.wrapper {
  background-color: #050505;
  min-height: 100vh;
  padding: 20px;
  color: #fff;
}
.title {
  font-size: 24px;
  font-weight: bold;
  text-align: center;
  margin-bottom: 30px;
  color: #ed602b;
}
.calculator {
  margin-top: 30px;
  padding: 20px;
  background-color: rgba(255,255,255,0.1);
  border-radius: 8px;
}
.input-group {
  margin-bottom: 20px;
}
.label {
  display: block;
  margin-bottom: 8px;
  font-size: 16px;
}
.input {
  width: 100%;
  padding: 12px;
  border: 1px solid #444;
  border-radius: 6px;
  background-color: #111;
  color: #fff;
}
.picker {
  padding: 12px;
  border: 1px solid #444;
  border-radius: 6px;
  background-color: #111;
  color: #fff;
}
.btn {
  background-color: #ed602b;
  color: white;
  padding: 14px;
  border-radius: 6px;
  text-align: center;
  font-size: 16px;
  margin-top: 10px;
}
.result {
  margin-top: 20px;
  padding: 15px;
  background-color: rgba(237,96,43,0.1);
  border-radius: 6px;
  border: 1px solid rgba(237,96,43,0.3);
}
.value {
  font-weight: bold;
  font-size: 18px;
  color: #ed602b;
}
</style>
